import { collectPanelParamKeys } from '../panel/panelRedirect.js'
import { fpColumns } from './fpColumns.js'
import {
  builderFingerprintHeaders,
  builderQuestionHeaders,
  partitionCombinedExportKeys,
  passThroughCells,
  passThroughHeaders,
} from './exportColumnLayout.js'
import { rowsToCSV, rowsToCSVLines } from './formatting.js'
import { formatAnswer } from './formatAnswer.js'

export { rowsToCSV, rowsToCSVLines, collectPanelParamKeys }

export function buildCsvParts(surveyItems, survey = null, options = {}) {
  const { panelKeys = [], includePassThrough = false } = options
  const passKeys = includePassThrough ? panelKeys : []
  const questions = (surveyItems || []).filter((i) => i.itemType === 'question')
  const fpSettings = survey?.settings?.fingerprinting
  const fpEnabled = fpSettings?.enabled
  const fpCols = fpEnabled ? fpColumns(fpSettings.signals) : []

  const headers = [
    'Response ID',
    'Timestamp',
    'Status',
    ...builderQuestionHeaders(questions),
    ...builderFingerprintHeaders(fpCols),
    ...passThroughHeaders(passKeys),
  ]

  return { questions, fpCols, passKeys, headers }
}

export function responseToRow(entry, idx, questions, fpCols, passKeys = []) {
  const { id, timestamp, status, responses, companions, fingerprint, panelParams } = entry
  return [
    id || `R${String(idx + 1).padStart(3, '0')}`,
    timestamp || new Date().toISOString(),
    status || 'complete',
    ...questions.map((q) => formatAnswer(q, responses, companions)),
    ...fpCols.map((c) => fingerprint?.[c.key] ?? ''),
    ...passThroughCells(panelParams, passKeys),
  ]
}

export function generateCSV(surveyItems, responsesArray, survey = null, options = {}) {
  const includePassThrough = Boolean(options.includePassThrough)
  const panelKeys = includePassThrough ? collectPanelParamKeys(responsesArray) : []
  const { questions, fpCols, passKeys, headers } = buildCsvParts(surveyItems, survey, {
    panelKeys,
    includePassThrough,
  })
  const rows = (responsesArray || []).map((entry, idx) =>
    responseToRow(entry, idx, questions, fpCols, passKeys),
  )
  return rowsToCSV([headers, ...rows])
}

/** Survey rows + Panel profile columns (invitation URL params optional at end). */
export function buildCombinedCsvString(surveyItems, survey, entries, panelMeta, options = {}) {
  const includePassThrough = Boolean(options.includePassThrough)
  const passKeys = includePassThrough ? collectPanelParamKeys(entries) : []
  const { questions, fpCols } = buildCsvParts(surveyItems, survey, { includePassThrough: false })
  const exportKeys = panelMeta.exportKeys || []
  const columnHeaders = panelMeta.columnHeaders || {}
  const { profileKeys, joinerKeys } = partitionCombinedExportKeys(exportKeys)
  const label = (k) => columnHeaders[k] || k
  const builderHeaders = [
    ...builderQuestionHeaders(questions),
    ...builderFingerprintHeaders(fpCols),
  ]

  const headers = [
    'Response ID',
    'Timestamp',
    'Status',
    'Panel: match',
    ...profileKeys.map(label),
    ...builderHeaders,
    ...joinerKeys.map(label),
    ...passThroughHeaders(passKeys),
  ]

  const rows = (entries || []).map((entry, idx) => {
    const surveyCells = responseToRow(entry, idx, questions, fpCols, [])
    const panelRow = panelMeta.rows?.[entry.id]
    const values = panelRow?.values || {}
    return [
      ...surveyCells.slice(0, 3),
      panelRow?.match ? 'Yes' : '',
      ...profileKeys.map((key) => values[key] ?? ''),
      ...surveyCells.slice(3),
      ...joinerKeys.map((key) => values[key] ?? ''),
      ...passThroughCells(entry.panelParams, passKeys),
    ]
  })
  return rowsToCSV([headers, ...rows])
}