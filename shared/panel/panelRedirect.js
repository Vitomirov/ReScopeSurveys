/**
 * Panel invitation URLs, param merge, and survey settings validation (SPA + API).
 */

export const PANEL_REDIRECT_URL_KEYS = [
  'completeRedirectUrl',
  'terminateRedirectUrl',
  'quotaFullRedirectUrl',
]

const MAX_PANEL_PARAM_KEYS = 32
const MAX_PANEL_PARAM_KEY_LEN = 64
const MAX_PANEL_PARAM_VALUE_LEN = 512

/** Unwrap markdown links and trim; does not validate. */
export function normalizePanelRedirectUrlInput(raw) {
  if (typeof raw !== 'string') return ''
  let s = raw.trim()
  if (!s) return ''
  const md = s.match(/^\[([^\]]*)\]\((\S+)\)$/)
  if (md) s = md[2].trim()
  const angle = s.match(/^<(\S+)>$/)
  if (angle) s = angle[1].trim()
  return s
}

export function isPanelParamPlaceholder(value) {
  if (value == null) return true
  const s = String(value).trim()
  if (!s) return true
  if (/^\[[^\]]+\]$/.test(s)) return true
  if (/^\{\{[^}]+\}\}$/.test(s)) return true
  if (/^placeholder$/i.test(s)) return true
  return false
}

export function validatePanelRedirectUrl(raw) {
  const normalized = normalizePanelRedirectUrlInput(raw)
  if (!normalized) return { ok: true, value: '' }
  if (/[\s<>]/.test(normalized.split('?')[0].split('#')[0])) {
    return { ok: false, value: '', error: 'URL must not contain spaces or angle brackets in the host.' }
  }
  if (/^\[/.test(normalized) && !normalized.includes('://')) {
    return { ok: false, value: '', error: 'Paste the URL only, not Markdown link syntax.' }
  }
  try {
    const parsed = new URL(normalized)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, value: '', error: 'URL must start with http:// or https://.' }
    }
    return { ok: true, value: parsed.toString() }
  } catch {
    return { ok: false, value: '', error: 'Enter a valid http or https URL.' }
  }
}

export function isSafePanelRedirectUrl(url) {
  if (!url || typeof url !== 'string') return false
  const v = validatePanelRedirectUrl(url)
  return v.ok && Boolean(v.value || !url.trim())
}

/** @returns {number|null} disabled when null */
export function parseMaxCompletes(raw) {
  if (raw == null || raw === '') return null
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim())
  if (!Number.isInteger(n) || n < 1) return NaN
  return n
}

export function getPanelRedirectSettingsErrors(settings) {
  const errors = {}
  if (!settings || typeof settings !== 'object') return errors
  for (const key of PANEL_REDIRECT_URL_KEYS) {
    const raw = settings[key]
    if (raw == null || String(raw).trim() === '') continue
    const v = validatePanelRedirectUrl(raw)
    if (!v.ok) errors[key] = v.error || 'Invalid URL'
  }
  const max = settings.maxCompletes
  if (max != null && max !== '' && max !== 0) {
    const parsed = parseMaxCompletes(max)
    if (Number.isNaN(parsed)) {
      errors.maxCompletes = 'Enter a whole number of 1 or greater, or leave empty to disable.'
    }
  }
  return errors
}

export function applyValidatedPanelRedirectSettings(settings) {
  if (!settings || typeof settings !== 'object') {
    return { ok: true, settings: settings || {} }
  }
  const errors = getPanelRedirectSettingsErrors(settings)
  if (Object.keys(errors).length) return { ok: false, errors }

  const next = { ...settings }
  for (const key of PANEL_REDIRECT_URL_KEYS) {
    const v = validatePanelRedirectUrl(settings[key])
    next[key] = v.value
  }
  const max = parseMaxCompletes(settings.maxCompletes)
  next.maxCompletes = max
  return { ok: true, settings: next }
}

export function panelParamsFromSearchParams(params) {
  const out = {}
  if (!(params instanceof URLSearchParams)) return out
  let count = 0
  for (const [key, value] of params.entries()) {
    if (count >= MAX_PANEL_PARAM_KEYS) break
    if (!key || key.length > MAX_PANEL_PARAM_KEY_LEN) continue
    const v = String(value).slice(0, MAX_PANEL_PARAM_VALUE_LEN)
    out[key] = v
    count += 1
  }
  return out
}

/** Server-side clamp for stored response payloads. */
export function sanitizePanelParams(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {}
  const out = {}
  let count = 0
  for (const [key, value] of Object.entries(obj)) {
    if (count >= MAX_PANEL_PARAM_KEYS) break
    if (typeof key !== 'string' || !key || key.length > MAX_PANEL_PARAM_KEY_LEN) continue
    if (typeof value !== 'string') continue
    out[key] = value.slice(0, MAX_PANEL_PARAM_VALUE_LEN)
    count += 1
  }
  return out
}

export function mergeInboundParams(baseUrl, inbound) {
  const safe = validatePanelRedirectUrl(baseUrl)
  if (!safe.ok || !safe.value) return null
  const params = inbound instanceof URLSearchParams ? inbound : new URLSearchParams(inbound)
  if (!params.toString()) return safe.value
  const parsed = new URL(safe.value)
  for (const [key, value] of params.entries()) {
    if (!parsed.searchParams.has(key)) {
      parsed.searchParams.set(key, value)
      continue
    }
    const existing = parsed.searchParams.get(key)
    if (isPanelParamPlaceholder(existing)) parsed.searchParams.set(key, value)
  }
  const out = parsed.toString()
  return validatePanelRedirectUrl(out).ok ? out : null
}

export function collectPanelParamKeys(entries) {
  const keys = new Set()
  for (const entry of entries || []) {
    const p = entry?.panelParams
    if (!p || typeof p !== 'object') continue
    for (const key of Object.keys(p)) keys.add(key)
  }
  return [...keys].sort()
}