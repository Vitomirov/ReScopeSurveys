/**
 * Filesystem-safe survey title slug for download names.
 */
export function surveyFileSlug(surveyTitle) {
  const base = String(surveyTitle || 'survey').replace(/\s+/g, '_').replace(/[^\w.-]+/g, '')
  return base || 'survey'
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

/** Local wall-clock stamp: 2026-12-06_182925 (matches the user's clock). */
function localStamp(date) {
  return [
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`,
  ].join('_')
}

/**
 * Response export CSV name: slug + local date and time
 * (multiple exports per day must not collide).
 * Example: Sport_Watching_2026-12-06_182925.csv
 */
export function csvFilename(surveyTitle, exportedAt = new Date()) {
  const when = exportedAt instanceof Date ? exportedAt : new Date(exportedAt)
  const date = Number.isNaN(when.getTime()) ? new Date() : when
  return `${surveyFileSlug(surveyTitle)}_${localStamp(date)}.csv`
}
