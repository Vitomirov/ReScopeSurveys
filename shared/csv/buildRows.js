import { fpColumns } from './fpColumns.js'
import { rowsToCSV, rowsToCSVLines } from './formatting.js'
import { formatAnswer } from './formatAnswer.js'

export { rowsToCSV, rowsToCSVLines }

export function buildCsvParts(surveyItems, survey = null) {
  const questions  = (surveyItems || []).filter(i => i.itemType === 'question')
  const fpSettings = survey?.settings?.fingerprinting
  const fpEnabled  = fpSettings?.enabled
  const fpCols     = fpEnabled ? fpColumns(fpSettings.signals) : []

  const headers = [
    'Response ID',
    'Timestamp',
    'Status',
    ...questions.map((q, i) => `Q${i + 1}: ${q.text || `Question ${i + 1}`}`),
    ...fpCols.map(c => c.label),
  ]

  return { questions, fpCols, headers }
}

export function responseToRow(entry, idx, questions, fpCols) {
  const { id, timestamp, status, responses, companions, fingerprint } = entry
  return [
    id        || `R${String(idx + 1).padStart(3, '0')}`,
    timestamp || new Date().toISOString(),
    status    || 'complete',
    ...questions.map(q => formatAnswer(q, responses, companions)),
    ...fpCols.map(c => fingerprint?.[c.key] ?? ''),
  ]
}

export function generateCSV(surveyItems, responsesArray, survey = null) {
  const { questions, fpCols, headers } = buildCsvParts(surveyItems, survey)
  const rows = (responsesArray || []).map((entry, idx) =>
    responseToRow(entry, idx, questions, fpCols),
  )
  return rowsToCSV([headers, ...rows])
}
