/**
 * Status and date filters for CSV export (manual, email, automated).
 */

export const EXPORT_STATUSES = Object.freeze([
  'complete',
  'terminated',
  'partial',
  'dnc',
])

const ALLOWED_STATUSES = new Set(EXPORT_STATUSES)

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidDateOnly(value) {
  if (!DATE_ONLY_RE.test(value)) return false
  return !Number.isNaN(new Date(`${value}T12:00:00`).getTime())
}

export function normalizeExportStatuses(raw) {
  if (raw == null || !Array.isArray(raw)) return []
  return raw.filter(s => ALLOWED_STATUSES.has(s))
}

export function normalizeExportDateFields(raw) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const dateFrom = typeof input.dateFrom === 'string' ? input.dateFrom.trim().slice(0, 10) : ''
  const dateTo = typeof input.dateTo === 'string' ? input.dateTo.trim().slice(0, 10) : ''
  return {
    dateFrom: isValidDateOnly(dateFrom) ? dateFrom : '',
    dateTo: isValidDateOnly(dateTo) ? dateTo : '',
  }
}

/** Start of local calendar day (matches client applyFilters). */
export function startOfDayFromDateField(dateFrom) {
  if (!dateFrom) return null
  const from = new Date(dateFrom)
  if (Number.isNaN(from.getTime())) return null
  from.setHours(0, 0, 0, 0)
  return from
}

/** End of local calendar day (matches client applyFilters). */
export function endOfDayFromDateField(dateTo) {
  if (!dateTo) return null
  const to = new Date(dateTo)
  if (Number.isNaN(to.getTime())) return null
  to.setHours(23, 59, 59, 999)
  return to
}

function toDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (value == null || value === '') return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function maxDate(a, b) {
  if (!a) return b
  if (!b) return a
  return a.getTime() >= b.getTime() ? a : b
}

function minDate(a, b) {
  if (!a) return b
  if (!b) return a
  return a.getTime() <= b.getTime() ? a : b
}

/**
 * Resolve inclusive/exclusive timestamp bounds for DB queries and email freezes.
 * @returns {{ windowFrom: Date|null, windowTo: Date, fromInclusive: boolean }}
 */
export function resolveExportWindow({
  lastExportAt = null,
  dateFrom = '',
  dateTo = '',
  sinceLastExport = null,
  allTime = false,
  now = new Date(),
} = {}) {
  const nowDate = toDate(now) || new Date()
  const last = toDate(lastExportAt)
  const sinceCutoff = toDate(sinceLastExport)
  const fromDay = startOfDayFromDateField(dateFrom)
  const toDay = endOfDayFromDateField(dateTo)

  let windowFrom = null
  let windowTo = nowDate
  let fromInclusive = false

  if (sinceCutoff) {
    let lower = sinceCutoff
    if (last && last.getTime() > lower.getTime()) lower = last
    if (fromDay) {
      if (fromDay.getTime() > lower.getTime()) {
        lower = fromDay
        fromInclusive = true
      } else if (fromDay.getTime() === lower.getTime()) {
        fromInclusive = true
      }
    }
    windowFrom = lower
    windowTo = toDay || nowDate
  } else if (dateFrom || dateTo) {
    windowFrom = fromDay
    fromInclusive = Boolean(fromDay)
    windowTo = toDay || nowDate
  } else if (allTime) {
    windowFrom = null
    fromInclusive = false
    windowTo = nowDate
  } else {
    windowFrom = last
    fromInclusive = false
    windowTo = nowDate
  }

  return { windowFrom, windowTo, fromInclusive }
}

/** Cap window end (e.g. automated dispatch batch). */
export function capExportWindowEnd(bounds, capTo) {
  const cap = toDate(capTo)
  if (!cap) return bounds
  return {
    ...bounds,
    windowTo: minDate(bounds.windowTo, cap) || cap,
  }
}

/**
 * Prisma-style timestamp clause for export counts and streams.
 */
export function buildExportTimestampWhere(windowFrom, windowTo, fromInclusive = false) {
  const timestamp = {}
  if (windowFrom) {
    if (fromInclusive) timestamp.gte = windowFrom
    else timestamp.gt = windowFrom
  }
  if (windowTo) timestamp.lte = windowTo
  return Object.keys(timestamp).length ? timestamp : undefined
}

/**
 * Client-side filter (matches stored response rows).
 */
export function responseMatchesExportFilters(response, filters = {}) {
  const statuses = normalizeExportStatuses(filters.statuses)
  if (statuses.length && !statuses.includes(response.status)) return false

  const { dateFrom, dateTo } = normalizeExportDateFields(filters)
  const ts = toDate(response.timestamp)
  if (!ts) return false

  const fromDay = startOfDayFromDateField(dateFrom)
  if (fromDay && ts < fromDay) return false

  const toDay = endOfDayFromDateField(dateTo)
  if (toDay && ts > toDay) return false

  const sinceCutoff = toDate(filters.sinceLastExport)
  if (sinceCutoff && ts <= sinceCutoff) return false

  return true
}