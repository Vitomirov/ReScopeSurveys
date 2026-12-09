/**
 * Since-last-export email: manual trigger and automated dispatch.
 */
import { canCallEmailExport } from '../../../../shared/exports/exportCallers.js'
import { exportTimeZoneForSurveyRecord } from '../../../../shared/exports/exportTimeZone.js'
import { surveyTitleOf } from '../../../../shared/exports/responseNotifications.js'
import {
  lastExportAtForSurvey,
  recordSurveyExport,
} from '../notifications/responseNotifications.js'
import {
  exportDigestEmail,
  exportEmptyNoteEmail,
} from '../email/exportEmails.js'
import { cancelAutoExportDispatch } from './autoExportDispatch.js'

const ALLOWED_STATUSES = new Set(['complete', 'terminated', 'partial', 'dnc'])

export function assertCanCallEmailExport(reply, {
  userId,
  role,
  createdById,
  exportCallers,
}) {
  if (canCallEmailExport({ userId, role, createdById, exportCallers })) {
    return true
  }
  reply.code(403).send({ error: 'Not allowed to email exports for this survey', code: 'FORBIDDEN' })
  return false
}

function normalizeStatuses(raw) {
  if (raw == null || !Array.isArray(raw)) return null
  const cleaned = raw.filter(s => ALLOWED_STATUSES.has(s))
  return cleaned.length ? cleaned : null
}

function toDate(value, fallback = new Date()) {
  if (value instanceof Date) return value
  if (value == null) return fallback
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? fallback : d
}

async function countNewSinceExport(prisma, {
  organizationId,
  surveyId,
  windowFrom,
  statuses = null,
}) {
  return prisma.response.count({
    where: {
      organizationId,
      surveyId,
      ...(windowFrom ? { timestamp: { gt: windowFrom } } : {}),
      ...(statuses?.length ? { status: { in: statuses } } : {}),
    },
  })
}

async function countAllResponses(prisma, { organizationId, surveyId }) {
  return prisma.response.count({ where: { organizationId, surveyId } })
}

function buildExportFilters({
  windowFrom,
  windowTo,
  statuses,
  source,
  collectionFrom,
  collectionTo,
}) {
  const fromIso = windowFrom ? windowFrom.toISOString() : null
  const toIso = windowTo.toISOString()
  const collFromIso = collectionFrom.toISOString()
  const collToIso = collectionTo.toISOString()
  return {
    sinceLastExport: true,
    windowFrom: fromIso,
    windowTo: toIso,
    statuses: statuses || [],
    source,
    collectionFrom: collFromIso,
    collectionTo: collToIso,
  }
}

async function persistExport(app, data, { cancelPending = false } = {}) {
  const row = await recordSurveyExport(app.prisma, data)
  if (cancelPending) await cancelAutoExportDispatch(app, data.surveyId)
  app.cache.invalidateSurvey(data.surveyId, data.organizationId)
  return row
}

async function sendDigest(app, {
  survey,
  organizationId,
  recipient,
  newCount,
  filters,
  automated,
  exportedById,
}) {
  const surveyTitle = surveyTitleOf(survey)
  const callerName = recipient.name || recipient.email || 'there'
  const to = recipient.email
  if (!to) {
    const err = new Error(automated
      ? 'Survey creator has no email address'
      : 'Caller has no email address')
    err.statusCode = 400
    throw err
  }

  const totalResponses = await countAllResponses(app.prisma, {
    organizationId,
    surveyId: survey.id,
  })

  const row = await persistExport(app, {
    surveyId: survey.id,
    organizationId,
    exportedById,
    rowCount: newCount,
    filters,
  }, { cancelPending: !automated })

  const mail = exportDigestEmail({
    appUrl: app.config.appUrl,
    surveyId: survey.id,
    exportId: row.id,
    surveyTitle,
    newCount,
    callerName,
    totalResponses,
    collectionFrom: filters.collectionFrom,
    collectionTo: filters.collectionTo,
    exportTimeZone: exportTimeZoneForSurveyRecord(survey),
    automated,
  })
  await app.mailer.send({ to, ...mail })

  return { ok: true, newCount, emailed: true, empty: false, exportId: row.id }
}

/**
 * @returns {Promise<{ ok: true, newCount: number, emailed: true, exportId?: string, empty: boolean }>}
 */
export async function runManualEmailExport(app, {
  survey,
  organizationId,
  caller,
  statuses: rawStatuses = null,
}) {
  const statuses = normalizeStatuses(rawStatuses)
  const last = await lastExportAtForSurvey(app.prisma, survey.id)
  const windowFrom = last?.exportedAt ?? null
  const windowTo = new Date()

  const newCount = await countNewSinceExport(app.prisma, {
    organizationId,
    surveyId: survey.id,
    windowFrom,
    statuses,
  })

  const surveyTitle = surveyTitleOf(survey)
  const callerName = caller.name || caller.email || 'there'

  if (!caller.email) {
    const err = new Error('Caller has no email address')
    err.statusCode = 400
    throw err
  }

  if (newCount === 0) {
    await app.mailer.send({
      to: caller.email,
      ...exportEmptyNoteEmail({ surveyTitle, callerName }),
    })
    return { ok: true, newCount: 0, emailed: true, empty: true }
  }

  const collectionFrom = windowFrom ?? windowTo
  const filters = buildExportFilters({
    windowFrom,
    windowTo,
    statuses,
    source: 'email',
    collectionFrom,
    collectionTo: windowTo,
  })

  return sendDigest(app, {
    survey,
    organizationId,
    recipient: caller,
    newCount,
    filters,
    automated: false,
    exportedById: caller.id,
  })
}

export async function runAutomatedEmailExport(app, {
  survey,
  organizationId,
  creator,
  collectionFrom,
  collectionTo,
}) {
  const last = await lastExportAtForSurvey(app.prisma, survey.id)
  const windowFrom = last?.exportedAt ?? null
  const windowTo = toDate(collectionTo)
  const collFrom = toDate(collectionFrom)

  const newCount = await countNewSinceExport(app.prisma, {
    organizationId,
    surveyId: survey.id,
    windowFrom,
  })

  if (newCount === 0) {
    return { ok: true, newCount: 0, emailed: false, empty: true }
  }

  const filters = buildExportFilters({
    windowFrom,
    windowTo,
    statuses: [],
    source: 'auto',
    collectionFrom: collFrom,
    collectionTo: windowTo,
  })

  return sendDigest(app, {
    survey,
    organizationId,
    recipient: creator,
    newCount,
    filters,
    automated: true,
    exportedById: null,
  })
}