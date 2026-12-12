// ─── White-label document title / favicon helpers (client + server) ─────────
import { RESCOPESURVEYS_HOST, parseSurveyHost } from './urls/surveyUrl.js'

export const PLATFORM_DOCUMENT_TITLE = 'Rescope Surveys — Builder'

/** True for enterprise custom survey hosts (not surveys.rescopesurveys.com). */
export function isWhiteLabelSurveyHost(hostname) {
  const clientDomain = parseSurveyHost(hostname)
  if (!clientDomain) return false
  return clientDomain !== RESCOPESURVEYS_HOST
}

/**
 * Document title for public surfaces.
 * White-label: "{Survey Title} - {Tenant Brand Name}" or "{Tenant Brand Name}".
 * Platform: leave Rescope branding (SPA default / marketing handles its own).
 */
export function formatWhiteLabelDocumentTitle({ surveyTitle, brandName } = {}) {
  const brand = String(brandName || '').trim() || 'Survey'
  const survey = String(surveyTitle || '').trim()
  if (survey) return `${survey} - ${brand}`
  return brand
}

/** Cache-busting favicon path for white-label hosts (nginx proxies to API). */
export function whiteLabelFaviconHref(updatedAt) {
  const version = updatedAt ? new Date(updatedAt).getTime() : Date.now()
  const safe = Number.isFinite(version) && version > 0 ? version : Date.now()
  return `/favicon.ico?v=${safe}`
}

/** Escape text for HTML element bodies. */
export function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** Escape text for HTML attribute values. */
export function escapeHtmlAttr(value) {
  return escapeHtmlText(value).replace(/"/g, '&quot;')
}
