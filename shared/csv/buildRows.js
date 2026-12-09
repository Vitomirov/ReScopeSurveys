import { collectPanelParamKeys } from '../panel/panelRedirect.js'
import { fpColumns } from './fpColumns.js'
import { rowsToCSV, rowsToCSVLines } from './formatting.js'
import { formatAnswer } from './formatAnswer.js'

export { rowsToCSV, rowsToCSVLines, collectPanelParamKeys }

export function buildCsvParts(surveyItems, survey = null, panelKeys = []) {
  const questions  = (surveyItems || []).filter(i => i.itemType === 'question')
  const fpSettings = survey?.settings?.fingerprinting
  const fpEnabled  = fpSettings?.enabled
  const fpCols     = fpEnabled ? fpColumns(fpSettings.signals) : []
  const panelCols  = (panelKeys || []).map((key) => `Panel: ${key}`)

  const headers = [
    'Response ID',
    'Timestamp',
    'Status',
    ...panelCols,
    ...questions.map((q, i) => `Q${i + 1}: ${q.text || `Question ${i + 1}`}`),
    ...fpCols.map(c => c.label),
  ]

  return { questions, fpCols, panelKeys: panelKeys || [], headers }
}

export function responseToRow(entry, idx, questions, fpCols, panelKeys = []) {
  const { id, timestamp, status, responses, companions, fingerprint, panelParams } = entry
  const panelCells = (panelKeys || []).map((key) => panelParams?.[key] ?? '')
  return [
    id        || `R${String(idx + 1).padStart(3, '0')}`,
    timestamp || new Date().toISOString(),
    status    || 'complete',
    ...panelCells,
    ...questions.map(q => formatAnswer(q, responses, companions)),
    ...fpCols.map(c => fingerprint?.[c.key] ?? ''),
  ]
}

export function generateCSV(surveyItems, responsesArray, survey = null) {
  const panelKeys = collectPanelParamKeys(responsesArray)
  const { questions, fpCols, headers } = buildCsvParts(surveyItems, survey, panelKeys)
  const rows = (responsesArray || []).map((entry, idx) =>
    responseToRow(entry, idx, questions, fpCols, panelKeys),
  )
  return rowsToCSV([headers, ...rows])
}
