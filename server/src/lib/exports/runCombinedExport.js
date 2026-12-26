/**
 * Manual combined survey + panel CSV (single download).
 */
import { MAX_COMBINED_EXPORT_ROWS } from '../../../../shared/exports/combinedExport.js'
import { responseMatchesExportFilters } from '../../../../shared/exports/exportFilters.js'
import { buildCombinedCsvString } from '../../../../shared/csv/buildRows.js'
import { rowToEntry } from '../survey/response/rowToEntry.js'
import { appendAudit } from '../audit.js'

export { MAX_COMBINED_EXPORT_ROWS }

function panelIntegration(config) {
  const base = String(config.panelAppUrl || '').trim().replace(/\/$/, '')
  const { clientId, clientSecret } = config.panelOauth || {}
  if (!base || !clientId || !clientSecret) return null
  return { base, clientId, clientSecret }
}

async function panelPost(config, body) {
  const integration = panelIntegration(config)
  if (!integration) {
    const err = new Error('Panel export integration is not configured.')
    err.statusCode = 503
    throw err
  }
  const res = await fetch(`${integration.base}/api/internal/builder/combined-export`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-panel-client-id': integration.clientId,
      'x-panel-client-secret': integration.clientSecret,
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let data = null
  if (text) {
    try { data = JSON.parse(text) } catch { data = { error: text } }
  }
  if (!res.ok) {
    const err = new Error(data?.error || 'Panel export request failed')
    err.statusCode = res.status >= 500 ? 502 : res.status
    throw err
  }
  return data
}

export function isPanelCombinedExportConfigured(config) {
  return Boolean(panelIntegration(config))
}

export function fetchPanelListForExport(config, { organizationId, builderUserId }) {
  return panelPost(config, { action: 'panels', organizationId, builderUserId })
}

function invitationFromEntry(entry) {
  const p = entry.panelParams || {}
  const pid = typeof p.pid === 'string' ? p.pid.trim() : ''
  const rid = typeof p.rid === 'string' ? p.rid.trim() : ''
  if (!pid || !rid) return null
  return {
    responseId: entry.id,
    pid,
    rid,
    sig: typeof p.sig === 'string' ? p.sig : undefined,
    exp: p.exp != null ? String(p.exp) : null,
    responseTimestamp: entry.timestamp,
  }
}

export async function runCombinedSurveyExport(app, {
  survey,
  organizationId,
  builderUserId,
  panelId,
  responseIds,
  filters = null,
  includePassThrough = false,
}) {
  if (!Array.isArray(responseIds) || !responseIds.length) {
    const err = new Error('responseIds must be a non-empty array')
    err.statusCode = 400
    throw err
  }
  if (responseIds.length > MAX_COMBINED_EXPORT_ROWS) {
    const err = new Error(
      `Combined export is limited to ${MAX_COMBINED_EXPORT_ROWS.toLocaleString()} responses. Narrow your filters.`,
    )
    err.statusCode = 413
    throw err
  }

  const uniqueIds = [...new Set(responseIds)]
  if (uniqueIds.length !== responseIds.length) {
    const err = new Error('responseIds must be unique')
    err.statusCode = 400
    throw err
  }

  const dbRows = await app.prisma.response.findMany({
    where: { organizationId, surveyId: survey.id, id: { in: uniqueIds } },
  })
  const byId = new Map(dbRows.map(r => [r.id, r]))
  if (uniqueIds.some(id => !byId.has(id))) {
    const err = new Error('One or more responses are no longer available for this survey')
    err.statusCode = 409
    throw err
  }

  const entries = responseIds.map(id => rowToEntry(byId.get(id)))

  if (filters && typeof filters === 'object') {
    for (const entry of entries) {
      if (!responseMatchesExportFilters(entry, filters)) {
        const err = new Error('Export selection no longer matches the active filters')
        err.statusCode = 409
        throw err
      }
    }
  }

  const lookup = await panelPost(app.config, {
    action: 'lookup',
    organizationId,
    builderUserId,
    panelId,
    surveyId: survey.id,
    invitations: entries.map(invitationFromEntry).filter(Boolean),
  })

  const exportKeys = lookup.exportKeys || []
  const empty = Object.fromEntries(exportKeys.map(k => [k, '']))
  const panelRows = { ...(lookup.rows || {}) }
  for (const entry of entries) {
    if (!panelRows[entry.id]) panelRows[entry.id] = { match: false, values: { ...empty } }
  }
  const panelMeta = { exportKeys, columnHeaders: lookup.columnHeaders || {}, rows: panelRows }

  const csv = buildCombinedCsvString(survey.items, survey.survey, entries, panelMeta, {
    includePassThrough: Boolean(includePassThrough),
  })

  await appendAudit(app.prisma, {
    organizationId,
    actorId: builderUserId,
    action: 'survey.export.combined',
    targetEntity: 'Survey',
    targetId: survey.id,
  })

  return { csv, rowCount: entries.length }
}