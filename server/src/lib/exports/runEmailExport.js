/**
 * Since-last-export email: manual trigger and automated dispatch.
 */
import {
  buildExportTimestampWhere,
  capExportWindowEnd,
  normalizeExportDateFields,
  normalizeExportStatuses,
  resolveExportWindow,
} from '../../../../shared/exports/exportFilters.js'
import {
  readAutoExportFromSurveySettings,
  resolveAutoExportRecipientUserIds,
  userHasExportEmail,
} from '../../../../shared/exports/autoExport.js'
import { exportTimeZoneForSurveyRecord } from '../../../../shared/exports/exportTimeZone.js'
import { surveyJsonSettings, surveyTitleOf } from '../../../../shared/exports/responseNotifications.js'
import {
  lastExportAtForSurvey,
  recordSurveyExport,
} from '../notifications/responseNotifications.js'
import { exportDigestEmail } from '../email/exportEmails.js'
import { cancelAutoExportDispatch } from './autoExportDispatch.js'

function toDate(value, fallback = new Date()) {
  if (value instanceof Date) return value
  if (value == null) return fallback
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? fallback : d
}

async function countInExportWindow(prisma, {
  organizationId,
  surveyId,
  windowFrom,
  windowTo,
  fromInclusive = false,
  statuses = null,
}) {
  const normalized = normalizeExportStatuses(statuses)
  const timestamp = buildExportTimestampWhere(windowFrom, windowTo, fromInclusive)
  return prisma.response.count({
    where: {
      organizationId,
      surveyId,
      ...(timestamp ? { timestamp } : {}),
      ...(normalized.length ? { status: { in: normalized } } : {}),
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
  dateFrom,
  dateTo,
}) {
  const fromIso = windowFrom ? windowFrom.toISOString() : null
  const toIso = windowTo.toISOString()
  const collFromIso = collectionFrom.toISOString()
  const collToIso = collectionTo.toISOString()
  const dates = normalizeExportDateFields({ dateFrom, dateTo })
  return {
    sinceLastExport: Boolean(fromIso),
    windowFrom: fromIso,
    windowTo: toIso,
    statuses: normalizeExportStatuses(statuses),
    dateFrom: dates.dateFrom || null,
    dateTo: dates.dateTo || null,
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

async function loadEmailableRecipients(prisma, organizationId, recipientIds) {
  if (!recipientIds.length) return []
  const users = await prisma.user.findMany({
    where: { organizationId, id: { in: recipientIds } },
    select: { id: true, email: true, name: true },
  })
  const byId = new Map(users.map(u => [u.id, u]))
  return recipientIds.map(id => byId.get(id)).filter(userHasExportEmail)
}

async function deliverExportDigests(app, {
  survey,
  organizationId,
  recipients,
  newCount,
  filters,
  automated,
  exportedById,
  cancelPending,
}) {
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
  }, { cancelPending })

  for (const recipient of recipients) {
    await emailExportDigest(app, {
      survey,
      exportId: row.id,
      recipient,
      newCount,
      filters,
      totalResponses,
      automated,
    })
  }

  return row
}

async function emailExportDigest(app, {
  survey,
  exportId,
  recipient,
  newCount,
  filters,
  totalResponses,
  automated,
}) {
  const surveyTitle = surveyTitleOf(survey)
  const callerName = recipient.name || recipient.email || 'there'
  const to = recipient.email
  if (!to) {
    const err = new Error(automated
      ? 'Recipient has no email address'
      : 'Caller has no email address')
    err.statusCode = 400
    throw err
  }

  const mail = exportDigestEmail({
    appUrl: app.config.appUrl,
    surveyId: survey.id,
    exportId,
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
  const row = await deliverExportDigests(app, {
    survey,
    organizationId,
    recipients: [recipient],
    newCount,
    filters,
    automated,
    exportedById,
    cancelPending: !automated,
  })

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
  dateFrom = '',
  dateTo = '',
  sinceLastExport = null,
  allTime = false,
}) {
  const statuses = normalizeExportStatuses(rawStatuses)
  const dates = normalizeExportDateFields({ dateFrom, dateTo })
  const last = await lastExportAtForSurvey(app.prisma, survey.id)
  const lastAt = last?.exportedAt ?? null

  const bounds = resolveExportWindow({
    lastExportAt: lastAt,
    dateFrom: dates.dateFrom,
    dateTo: dates.dateTo,
    sinceLastExport,
    allTime: Boolean(allTime),
    now: new Date(),
  })
  const { windowFrom, windowTo, fromInclusive } = bounds

  const newCount = await countInExportWindow(app.prisma, {
    organizationId,
    surveyId: survey.id,
    windowFrom,
    windowTo,
    fromInclusive,
    statuses,
  })

  if (newCount === 0) {
    return { ok: true, newCount: 0, emailed: false, empty: true }
  }

  if (!caller.email) {
    const err = new Error('Caller has no email address')
    err.statusCode = 400
    throw err
  }

  const collectionFrom = windowFrom ?? windowTo
  const filters = buildExportFilters({
    windowFrom,
    windowTo,
    statuses,
    source: 'email',
    collectionFrom,
    collectionTo: windowTo,
    dateFrom: dates.dateFrom,
    dateTo: dates.dateTo,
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

/**
 * @returns {Promise<{ ok: true, newCount: number, emailed: boolean, empty: boolean, exportId?: string, noRecipients?: boolean }>}
 */
export async function runAutomatedEmailExport(app, {
  survey,
  organizationId,
  creatorUserId,
  collectionFrom,
  collectionTo,
}) {
  const settings = readAutoExportFromSurveySettings(surveyJsonSettings(survey))
  const statuses = settings.statuses
  const dates = normalizeExportDateFields(settings)

  const last = await lastExportAtForSurvey(app.prisma, survey.id)
  const lastAt = last?.exportedAt ?? null
  const windowToCap = toDate(collectionTo)

  let bounds = resolveExportWindow({
    lastExportAt: lastAt,
    dateFrom: dates.dateFrom,
    dateTo: dates.dateTo,
    sinceLastExport: null,
    now: windowToCap,
  })
  bounds = capExportWindowEnd(bounds, windowToCap)
  const { windowFrom, windowTo, fromInclusive } = bounds
  const collFrom = toDate(collectionFrom)

  const newCount = await countInExportWindow(app.prisma, {
    organizationId,
    surveyId: survey.id,
    windowFrom,
    windowTo,
    fromInclusive,
    statuses,
  })

  if (newCount === 0) {
    return { ok: true, newCount: 0, emailed: false, empty: true }
  }

  const filters = buildExportFilters({
    windowFrom,
    windowTo,
    statuses,
    source: 'auto',
    collectionFrom: collFrom,
    collectionTo: windowTo,
    dateFrom: dates.dateFrom,
    dateTo: dates.dateTo,
  })

  const recipientIds = resolveAutoExportRecipientUserIds(settings, {
    creatorUserId: creatorUserId ?? survey.createdById,
  })
  if (!recipientIds.length) {
    return { ok: true, newCount, emailed: false, empty: false, noRecipients: true }
  }

  const recipients = await loadEmailableRecipients(
    app.prisma,
    organizationId,
    recipientIds,
  )

  if (!recipients.length) {
    return { ok: true, newCount, emailed: false, empty: false, noRecipients: true }
  }

  const row = await deliverExportDigests(app, {
    survey,
    organizationId,
    recipients,
    newCount,
    filters,
    automated: true,
    exportedById: null,
    cancelPending: false,
  })

  return { ok: true, newCount, emailed: true, empty: false, exportId: row.id }
}