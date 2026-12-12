/**
 * Event-driven automated export dispatch (debounce + max-wait coalescing).
 */
import {
  computeScheduledDueAt,
  readAutoExportFromSurveySettings,
  shouldDispatchExport,
} from '../../../../shared/exports/autoExport.js'
import { surveyJsonSettings } from '../../../../shared/exports/responseNotifications.js'
import { assertEmailExportAllowed } from './assertEmailExport.js'
import { runAutomatedEmailExport } from './runEmailExport.js'

const REDIS_ZSET_KEY = 'rescope:export-dispatch-due'
const POLL_MS = 2_000
const BATCH_SIZE = 25

const TERMINAL_STATUSES = new Set(['complete', 'terminated', 'dnc'])

function wait(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms) })
}

function scoreFromDate(date) {
  return new Date(date).getTime()
}

async function syncRedisDue(redis, surveyId, scheduledDueAt) {
  if (!redis?.isOpen) return
  await redis.zAdd(REDIS_ZSET_KEY, {
    score: scoreFromDate(scheduledDueAt),
    value: surveyId,
  })
}

async function removeRedisDue(redis, surveyId) {
  if (!redis?.isOpen) return
  await redis.zRem(REDIS_ZSET_KEY, surveyId)
}

export async function cancelAutoExportDispatch(app, surveyId) {
  if (!surveyId) return
  await removeRedisDue(app.redis, surveyId)
  try {
    await app.prisma.surveyExportDispatch.deleteMany({ where: { surveyId } })
  } catch {
    // table may be missing in old DBs until migrate
  }
}

/**
 * After a terminal response upsert — extend or open a dispatch cycle.
 */
export async function touchAutoExportDispatch(app, {
  surveyId,
  organizationId,
  status,
  eventAt = new Date(),
}) {
  if (!surveyId || !organizationId || !TERMINAL_STATUSES.has(status)) return

  const gate = await assertEmailExportAllowed(app.prisma, organizationId)
  if (!gate.ok) return

  const survey = await app.prisma.survey.findFirst({
    where: { id: surveyId, organizationId },
    select: { survey: true, createdById: true },
  })
  if (!survey?.createdById) return

  const autoExport = readAutoExportFromSurveySettings(surveyJsonSettings(survey))
  if (!autoExport.enabled) return

  const now = eventAt instanceof Date ? eventAt : new Date(eventAt)
  const existing = await app.prisma.surveyExportDispatch.findUnique({
    where: { surveyId },
  })

  const cycleStartedAt = existing?.cycleStartedAt ?? now
  const lastEventAt = now
  const scheduledDueAt = computeScheduledDueAt({
    cycleStartedAt,
    lastEventAt,
    quietMs: autoExport.quietMs,
    maxWaitMs: autoExport.maxWaitMs,
    now,
  })

  await app.prisma.surveyExportDispatch.upsert({
    where: { surveyId },
    create: {
      surveyId,
      organizationId,
      cycleStartedAt,
      lastEventAt,
      scheduledDueAt,
    },
    update: {
      lastEventAt,
      scheduledDueAt,
    },
  })

  await syncRedisDue(app.redis, surveyId, scheduledDueAt)
}

async function recoverOverdueFromDb(app) {
  const now = new Date()
  const rows = await app.prisma.surveyExportDispatch.findMany({
    where: { scheduledDueAt: { lte: now } },
    take: BATCH_SIZE,
    select: { surveyId: true, scheduledDueAt: true },
  })
  for (const row of rows) {
    await syncRedisDue(app.redis, row.surveyId, row.scheduledDueAt)
  }
}

async function dispatchSurvey(app, surveyId) {
  const row = await app.prisma.surveyExportDispatch.findUnique({ where: { surveyId } })
  if (!row) {
    await removeRedisDue(app.redis, surveyId)
    return
  }

  const survey = await app.prisma.survey.findFirst({
    where: { id: surveyId, organizationId: row.organizationId },
    select: {
      id: true,
      organizationId: true,
      createdById: true,
      survey: true,
    },
  })
  if (!survey?.createdById) {
    await cancelAutoExportDispatch(app, surveyId)
    return
  }

  const gate = await assertEmailExportAllowed(app.prisma, row.organizationId)
  if (!gate.ok) {
    await cancelAutoExportDispatch(app, surveyId)
    return
  }

  const autoExport = readAutoExportFromSurveySettings(surveyJsonSettings(survey))
  if (!autoExport.enabled) {
    await cancelAutoExportDispatch(app, surveyId)
    return
  }

  const now = new Date()
  if (!shouldDispatchExport({
    cycleStartedAt: row.cycleStartedAt,
    lastEventAt: row.lastEventAt,
    quietMs: autoExport.quietMs,
    maxWaitMs: autoExport.maxWaitMs,
    now,
  })) {
    const scheduledDueAt = computeScheduledDueAt({
      cycleStartedAt: row.cycleStartedAt,
      lastEventAt: row.lastEventAt,
      quietMs: autoExport.quietMs,
      maxWaitMs: autoExport.maxWaitMs,
      now,
    })
    await app.prisma.surveyExportDispatch.update({
      where: { surveyId },
      data: { scheduledDueAt },
    })
    await syncRedisDue(app.redis, surveyId, scheduledDueAt)
    return
  }

  const creator = await app.prisma.user.findUnique({
    where: { id: survey.createdById },
    select: { id: true, email: true, name: true },
  })
  if (!creator?.email) {
    await cancelAutoExportDispatch(app, surveyId)
    return
  }

  try {
    await runAutomatedEmailExport(app, {
      survey,
      organizationId: row.organizationId,
      creator,
      collectionFrom: row.cycleStartedAt,
      collectionTo: now,
    })
    await cancelAutoExportDispatch(app, surveyId)
  } catch (err) {
    app.log?.error?.({ err, surveyId }, 'automated export dispatch failed')
  }
}

async function pollDueSurveys(app) {
  const nowMs = Date.now()
  if (app.redis?.isOpen) {
    const ids = await app.redis.zRangeByScore(REDIS_ZSET_KEY, 0, nowMs, {
      LIMIT: { offset: 0, count: BATCH_SIZE },
    })
    for (const surveyId of ids) {
      await dispatchSurvey(app, surveyId)
    }
    return
  }

  const rows = await app.prisma.surveyExportDispatch.findMany({
    where: { scheduledDueAt: { lte: new Date(nowMs) } },
    take: BATCH_SIZE,
    select: { surveyId: true },
  })
  for (const row of rows) {
    await dispatchSurvey(app, row.surveyId)
  }
}

const localTimers = new Map()

function scheduleLocalTimer(app, surveyId, scheduledDueAt) {
  const existing = localTimers.get(surveyId)
  if (existing) clearTimeout(existing)
  const delay = Math.max(0, scoreFromDate(scheduledDueAt) - Date.now())
  const timer = setTimeout(() => {
    localTimers.delete(surveyId)
    dispatchSurvey(app, surveyId).catch(() => {})
  }, delay)
  if (typeof timer.unref === 'function') timer.unref()
  localTimers.set(surveyId, timer)
}

export async function touchAutoExportDispatchWithLocalFallback(app, ctx) {
  await touchAutoExportDispatch(app, ctx)
  if (app.redis?.isOpen) return
  const row = await app.prisma.surveyExportDispatch.findUnique({
    where: { surveyId: ctx.surveyId },
    select: { scheduledDueAt: true },
  })
  if (row) scheduleLocalTimer(app, ctx.surveyId, row.scheduledDueAt)
}

export function createExportDispatchWorker(app) {
  let stopped = false
  let running = null

  async function run() {
    try {
      await recoverOverdueFromDb(app)
    } catch (err) {
      app.log?.warn?.({ err }, 'export dispatch recovery skipped')
    }

    while (!stopped) {
      try {
        await pollDueSurveys(app)
      } catch (err) {
        app.log?.error?.({ err }, 'export dispatch poll failed')
      }
      await wait(POLL_MS)
    }
  }

  return {
    async start() {
      if (running) return
      stopped = false
      running = run().finally(() => { running = null })
    },
    async stop() {
      stopped = true
      if (running) await running.catch(() => {})
      for (const timer of localTimers.values()) clearTimeout(timer)
      localTimers.clear()
    },
  }
}

export async function registerExportDispatch(app) {
  const worker = createExportDispatchWorker(app)
  app.decorate('exportDispatch', worker)
  app.addHook('onClose', async () => { await worker.stop() })
  await worker.start()
}