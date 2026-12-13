/**
 * Automated CSV export delivery presets (quiet window + max-wait cap).
 */
import {
  normalizeExportDateFields,
  normalizeExportStatuses,
} from './exportFilters.js'

export const AUTO_EXPORT_PRESETS = {
  smart: { quietMinutes: 15, maxWaitMinutes: 60 },
  quiet: { quietMinutes: 30, maxWaitMinutes: 180 },
  instant: { quietMinutes: 0, maxWaitMinutes: 0 },
}

const PRESET_IDS = new Set(['smart', 'quiet', 'instant', 'custom'])
const MAX_RECIPIENT_USER_IDS = 200

export function userHasExportEmail(user) {
  return typeof user?.email === 'string' && Boolean(user.email.trim())
}

function normalizeRecipientUserIds(raw) {
  if (!Array.isArray(raw)) return []
  const seen = new Set()
  const out = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const id = item.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= MAX_RECIPIENT_USER_IDS) break
  }
  return out
}

/** Keep only IDs present in allowedIdSet (Set or iterable of strings). */
export function filterRecipientUserIds(ids, allowedIdSet) {
  const allowed = allowedIdSet instanceof Set ? allowedIdSet : new Set(allowedIdSet)
  return normalizeRecipientUserIds(ids).filter(id => allowed.has(id))
}

/**
 * Explicit recipientUserIds when non-empty; otherwise survey creator when known.
 */
export function resolveAutoExportRecipientUserIds(autoExport, { creatorUserId } = {}) {
  const ids = normalizeRecipientUserIds(autoExport?.recipientUserIds)
  if (ids.length) return ids
  if (typeof creatorUserId === 'string' && creatorUserId.trim()) {
    return [creatorUserId.trim()]
  }
  return []
}

function clampMinutes(value, fallback) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return fallback
  return Math.min(Math.floor(n), 24 * 60)
}

export function normalizeAutoExport(raw) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const enabled = Boolean(input.enabled)
  let preset = typeof input.preset === 'string' ? input.preset.trim().toLowerCase() : 'smart'
  if (!PRESET_IDS.has(preset)) preset = 'smart'

  const base = preset === 'custom'
    ? {
      quietMinutes: clampMinutes(input.quietMinutes, 15),
      maxWaitMinutes: clampMinutes(input.maxWaitMinutes, 60),
    }
    : { ...AUTO_EXPORT_PRESETS[preset] }

  const dates = normalizeExportDateFields(input)

  return {
    enabled,
    preset,
    quietMinutes: base.quietMinutes,
    maxWaitMinutes: base.maxWaitMinutes,
    quietMs: base.quietMinutes * 60_000,
    maxWaitMs: base.maxWaitMinutes * 60_000,
    statuses: normalizeExportStatuses(input.statuses),
    dateFrom: dates.dateFrom,
    dateTo: dates.dateTo,
    recipientUserIds: normalizeRecipientUserIds(input.recipientUserIds),
  }
}

export function readAutoExportFromSurveySettings(settings) {
  const survey = settings && typeof settings === 'object' ? settings : {}
  return normalizeAutoExport(survey.autoExport)
}

/** Strip Custom preset when org entitlement is off (client + server). Returns stored shape or null. */
export function sanitizeAutoExportForEntitlements(raw, { allowCustom } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  const normalized = normalizeAutoExport(raw)
  if (normalized.preset !== 'custom' || allowCustom) {
    return toStoredAutoExport(normalized)
  }
  return toStoredAutoExport(normalizeAutoExport({ ...raw, preset: 'smart' }))
}

/** Persisted survey.settings.autoExport shape (drops derived quietMs fields). */
export function toStoredAutoExport(merged) {
  const stored = {
    enabled: merged.enabled,
    preset: merged.preset,
    statuses: merged.statuses,
    dateFrom: merged.dateFrom,
    dateTo: merged.dateTo,
  }
  if (merged.preset === 'custom') {
    stored.quietMinutes = merged.quietMinutes
    stored.maxWaitMinutes = merged.maxWaitMinutes
  }
  const recipients = normalizeRecipientUserIds(merged.recipientUserIds)
  if (recipients.length) stored.recipientUserIds = recipients
  return stored
}

function toMs(value) {
  if (value instanceof Date) return value.getTime()
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : NaN
}

/**
 * Next wake time: earliest of debounce settle or max-wait cap from cycle anchor.
 */
export function computeScheduledDueAt({
  cycleStartedAt,
  lastEventAt,
  quietMs,
  maxWaitMs,
  now = Date.now(),
} = {}) {
  const anchorMs = toMs(cycleStartedAt)
  const lastMs = toMs(lastEventAt)
  const nowMs = toMs(now)
  if (!Number.isFinite(anchorMs) || !Number.isFinite(lastMs)) {
    return new Date(Number.isFinite(nowMs) ? nowMs : Date.now())
  }
  const debounceDue = lastMs + (quietMs ?? 0)
  const maxDue = anchorMs + (maxWaitMs ?? 0)
  const dueMs = Math.min(debounceDue, maxDue)
  return new Date(dueMs)
}

/**
 * Whether the dispatch worker should send at `now`.
 */
export function shouldDispatchExport({
  cycleStartedAt,
  lastEventAt,
  quietMs,
  maxWaitMs,
  now = Date.now(),
} = {}) {
  const anchorMs = toMs(cycleStartedAt)
  const lastMs = toMs(lastEventAt)
  const nowMs = toMs(now)
  if (!Number.isFinite(anchorMs) || !Number.isFinite(lastMs) || !Number.isFinite(nowMs)) {
    return false
  }
  const quietDone = nowMs >= lastMs + (quietMs ?? 0)
  const maxWaitHit = nowMs >= anchorMs + (maxWaitMs ?? 0)
  return quietDone || maxWaitHit
}