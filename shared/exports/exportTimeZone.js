/**
 * IANA timezone handling for export emails (server must not use host local time).
 */
import { surveyJsonSettings } from './responseNotifications.js'

export function isValidIanaTimeZone(value) {
  const tz = typeof value === 'string' ? value.trim() : ''
  if (!tz) return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function normalizeExportTimeZone(value) {
  return isValidIanaTimeZone(value) ? value.trim() : 'UTC'
}

export function readExportTimeZoneFromSurveySettings(settings) {
  const raw = settings && typeof settings === 'object' && !Array.isArray(settings)
    ? settings.exportTimeZone
    : null
  return normalizeExportTimeZone(raw)
}

export function exportTimeZoneForSurveyRecord(surveyRecord) {
  return readExportTimeZoneFromSurveySettings(surveyJsonSettings(surveyRecord))
}


export function browserExportTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return isValidIanaTimeZone(tz) ? tz : 'UTC'
  } catch {
    return 'UTC'
  }
}

function calendarDayKey(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/**
 * @param {string|Date|null} collectionFrom ISO instant
 * @param {string|Date|null} collectionTo ISO instant
 * @param {string} [timeZone] IANA zone for the recipient
 */
export function formatCollectionWindow(collectionFrom, collectionTo, timeZone = 'UTC') {
  const from = collectionFrom ? new Date(collectionFrom) : null
  const to = collectionTo ? new Date(collectionTo) : null
  if (!from || !to || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return null
  }

  const zone = normalizeExportTimeZone(timeZone)
  const sameDay = calendarDayKey(from, zone) === calendarDayKey(to, zone)

  const dateFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  })

  if (sameDay) {
    return `Collected ${dateFmt.format(from)}, ${timeFmt.format(from)} – ${timeFmt.format(to)} (${zone})`
  }
  return `Collected ${dateFmt.format(from)} ${timeFmt.format(from)} – ${dateFmt.format(to)} ${timeFmt.format(to)} (${zone})`
}