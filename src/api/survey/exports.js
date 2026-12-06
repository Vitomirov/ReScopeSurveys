import { apiFetch, ApiError } from '../client'
import { useApi } from '@/config/api'
import { notifyAuthInvalidated } from '@/api/auth/authEvents'
import { AUTH_ERRORS } from '@/constants/auth/authCopy'

export async function fetchExportCapabilities() {
  return apiFetch('/api/surveys/exports/capabilities')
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

/** Email since-last-export digest (or empty note) to the caller. */
export async function emailSinceLastExport(surveyId, { statuses } = {}) {
  const body = {}
  if (Array.isArray(statuses) && statuses.length) body.statuses = statuses
  return apiFetch(`/api/surveys/${encodeURIComponent(surveyId)}/exports/email`, {
    method: 'POST',
    body,
  })
}

/** Toast copy for email-export API results (Dashboard + ExportManager). */
export function emailExportResultMessage(result) {
  if (result?.empty) return 'No new responses — note emailed to you.'
  const n = result?.newCount ?? 0
  return `Emailed download link for ${n} new response${n === 1 ? '' : 's'}.`
}

/**
 * Download a frozen export CSV as a Blob (bypasses apiFetch JSON parsing).
 * GET — no CSRF header needed.
 */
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
