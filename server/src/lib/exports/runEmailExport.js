/**
 * Since-last-export email runner: count → note or record+digest link.
 */
import { canCallEmailExport } from '../../../../shared/exportCallers.js'
import {
  lastExportAtForSurvey,
  recordSurveyExport,
} from '../notifications/responseNotifications.js'
import {
  exportDigestEmail,
  exportEmptyNoteEmail,
} from '../email/exportEmails.js'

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
  if (raw == null) return null
  if (!Array.isArray(raw)) return null
  const cleaned = raw.filter(s => ALLOWED_STATUSES.has(s))
  return cleaned.length ? cleaned : null
}

async function countNewResponses(prisma, {
  organizationId,
  surveyId,
  windowFrom,
  statuses,
}) {
  const where = {
    organizationId,
    surveyId,
    ...(windowFrom ? { timestamp: { gt: windowFrom } } : {}),
    ...(statuses?.length ? { status: { in: statuses } } : {}),
  }
  return prisma.response.count({ where })
}

/**
 * @returns {Promise<{ ok: true, newCount: number, emailed: true, exportId?: string, empty: boolean }>}
 */
export async function runEmailExport(app, {
  survey,
  organizationId,
  caller,
  statuses: rawStatuses = null,
}) {
  const statuses = normalizeStatuses(rawStatuses)
  const last = await lastExportAtForSurvey(app.prisma, survey.id)
  const windowFrom = last?.exportedAt ?? null
  const windowTo = new Date()

  const newCount = await countNewResponses(app.prisma, {
    organizationId,
    surveyId: survey.id,
    windowFrom,
    statuses,
  })

  const surveyTitle = survey.survey?.title || survey.title || 'Survey'
  const callerName = caller.name || caller.email || 'there'
  const to = caller.email

  if (!to) {
    const err = new Error('Caller has no email address')
    err.statusCode = 400
    throw err
  }

  if (newCount === 0) {
    const mail = exportEmptyNoteEmail({ surveyTitle, callerName })
    await app.mailer.send({ to, ...mail })
    return { ok: true, newCount: 0, emailed: true, empty: true }
  }

  const filters = {
    sinceLastExport: true,
    windowFrom: windowFrom ? windowFrom.toISOString() : null,
    windowTo: windowTo.toISOString(),
    statuses: statuses || [],
    source: 'email',
  }

  const row = await recordSurveyExport(app.prisma, {
    surveyId: survey.id,
    organizationId,
    exportedById: caller.id,
    rowCount: newCount,
    filters,
  })

  const mail = exportDigestEmail({
    appUrl: app.config.appUrl,
    surveyId: survey.id,
    exportId: row.id,
    surveyTitle,
    newCount,
    callerName,
  })
  await app.mailer.send({ to, ...mail })

  app.cache.invalidateSurvey(survey.id, organizationId)

  return {
    ok: true,
    newCount,
    emailed: true,
    empty: false,
    exportId: row.id,
  }
}
