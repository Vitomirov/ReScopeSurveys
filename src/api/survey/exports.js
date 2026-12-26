import { apiFetch, ApiError } from '../client'
import { useApi } from '@/config/api'
import { notifyAuthInvalidated } from '@/api/auth/authEvents'
import { AUTH_ERRORS } from '@/constants/auth/authCopy'

function readCsrfToken() {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)rs_csrf=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

export async function fetchExportCapabilities() {
  return apiFetch('/api/surveys/exports/capabilities')
}

export async function fetchPanelExportPanels(surveyId) {
  return apiFetch(`/api/surveys/${encodeURIComponent(surveyId)}/exports/panel-panels`)
}

export async function fetchLastExport(surveyId) {
  return apiFetch(`/api/surveys/${encodeURIComponent(surveyId)}/exports/last`)
}

export async function recordExportApi(surveyId, { rowCount, filters } = {}) {
  return apiFetch(`/api/surveys/${encodeURIComponent(surveyId)}/exports`, {
    method: 'POST',
    body: { rowCount, filters },
  })
}

/** Email export digest to the caller when matching responses exist; filters match Export Manager. */
export async function emailSinceLastExport(surveyId, filters = {}) {
  const body = {}
  if (Array.isArray(filters.statuses) && filters.statuses.length) {
    body.statuses = filters.statuses
  }
  if (filters.dateFrom) body.dateFrom = filters.dateFrom
  if (filters.dateTo) body.dateTo = filters.dateTo
  if (filters.sinceLastExport) body.sinceLastExport = filters.sinceLastExport
  if (filters.allTime) body.allTime = true
  return apiFetch(`/api/surveys/${encodeURIComponent(surveyId)}/exports/email`, {
    method: 'POST',
    body,
  })
}

/** Toast copy for email-export API results (Dashboard + ExportManager). */
export function emailExportResultMessage(result) {
  if (result?.empty) return 'No responses match your export filters.'
  const n = result?.newCount ?? 0
  return `Emailed download link for ${n} new response${n === 1 ? '' : 's'}.`
}

/**
 * Download a frozen export CSV as a Blob (bypasses apiFetch JSON parsing).
 * GET — no CSRF header needed.
 */
/** POST combined survey + Panel CSV (manual export with panel columns). */
export async function downloadCombinedExportCsv(
  surveyId,
  { panelId, responseIds, filters, includePassThrough } = {},
) {
  const path = `/api/surveys/${encodeURIComponent(surveyId)}/exports/combined`
  const headers = { 'Content-Type': 'application/json' }
  const csrfToken = readCsrfToken()
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken

  const res = await fetch(path, {
    method: 'POST',
    credentials: useApi ? 'include' : 'same-origin',
    headers,
    body: JSON.stringify({ panelId, responseIds, filters, includePassThrough }),
  })

  if (res.status === 401 && useApi) {
    notifyAuthInvalidated('UNAUTHORIZED')
    throw new ApiError(AUTH_ERRORS.sessionInvalid || 'Unauthorized', { status: 401 })
  }

  if (!res.ok) {
    let message = res.statusText || 'Download failed'
    try {
      const data = await res.json()
      if (data?.error) message = data.error
    } catch { /* non-JSON error body */ }
    throw new ApiError(message, { status: res.status })
  }

  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') || ''
  const match = disposition.match(/filename="([^"]+)"/)
  const filename = match?.[1] || 'combined_export.csv'
  return { blob, filename }
}

export async function downloadExportCsv(surveyId, exportId) {
  const path = `/api/surveys/${encodeURIComponent(surveyId)}/exports/${encodeURIComponent(exportId)}/download`

  const res = await fetch(path, {
    method: 'GET',
    credentials: useApi ? 'include' : 'same-origin',
  })

  if (res.status === 401 && useApi) {
    notifyAuthInvalidated('UNAUTHORIZED')
    throw new ApiError(AUTH_ERRORS.sessionInvalid || 'Unauthorized', { status: 401 })
  }

  if (!res.ok) {
    let message = res.statusText || 'Download failed'
    try {
      const data = await res.json()
      if (data?.error) message = data.error
    } catch { /* non-JSON error body */ }
    throw new ApiError(message, { status: res.status })
  }

  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') || ''
  const match = disposition.match(/filename="([^"]+)"/)
  const filename = match?.[1] || `export_${exportId}.csv`
  return { blob, filename }
}
