// ─── External Redirect Engine ───────────────────────────────────────────────
// Redirect on Next when a question rule matches. Reuses shared rule evaluation.

import {
  mergeInboundParams,
  validatePanelRedirectUrl,
} from '../../../../shared/panel/panelRedirect.js'
import { resolveQuestionRuleTarget } from './resolveQuestionRuleTarget.js'

export function isSafeExternalUrl(url) {
  if (!url || typeof url !== 'string') return false
  const v = validatePanelRedirectUrl(url)
  return v.ok && Boolean(v.value)
}

function validUrl(url) {
  return isSafeExternalUrl(url) ? url.trim() : null
}

/** Matching rule on this question, or null. */
export function resolveExternalRedirectUrl(question, answer, responses, allItems) {
  const rules = question.externalRedirectRules || []
  if (!rules.length) return null

  return resolveQuestionRuleTarget({
    rules,
    logic: question.externalRedirectLogic,
    question,
    answer,
    responses,
    allItems,
    getRuleTarget: (rule) => validUrl(rule.externalUrl),
    getFallbackTarget: () => validUrl(question.externalRedirectNoneUrl),
  })
}

/** First matching rule across page questions (checked when respondent clicks Next). */
export function resolvePageExternalRedirect(pageQuestions, responses, allItems) {
  for (const q of pageQuestions) {
    const url = resolveExternalRedirectUrl(q, responses[q.id], responses, allItems)
    if (url) return url
  }
  return null
}

/**
 * Panel invitation params from the survey URL (path `?…` or hash `#/take/id?…`).
 * Call once per session; O(k) in query key count.
 */
export function readInboundQueryParams(loc) {
  if (!loc) return new URLSearchParams()
  const search = loc.search
  if (search && search.length > 1) {
    return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  }
  const hash = String(loc.hash ?? '')
  const qIdx = hash.indexOf('?')
  if (qIdx >= 0) return new URLSearchParams(hash.slice(qIdx + 1))
  return new URLSearchParams()
}

/** Merge inbound keys; placeholders replaced; real configured values win. O(k). */
export function appendInboundParams(baseUrl, inbound) {
  return mergeInboundParams(baseUrl, inbound)
}

/** Survey outcome redirect with invitation params merged in. */
export function buildPanelRedirectUrl(baseUrl, inbound) {
  if (!baseUrl || typeof baseUrl !== 'string' || !baseUrl.trim()) return null
  return mergeInboundParams(baseUrl, inbound)
}

/**
 * Open a validated external URL.
 * Default: new tab (mid-survey). `sameWindow: true` for panel outcome return.
 */
export function openExternalRedirect(url, { sameWindow = false } = {}) {
  if (!isSafeExternalUrl(url)) return false
  const trimmed = url.trim()
  if (sameWindow) {
    window.location.assign(trimmed)
    return true
  }
  const opened = window.open(trimmed, '_blank', 'noopener,noreferrer')
  return Boolean(opened)
}
