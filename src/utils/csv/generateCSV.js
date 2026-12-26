import {
  buildCsvParts,
  collectPanelParamKeys,
  responseToRow,
  rowsToCSV,
  rowsToCSVLines,
  generateCSV as generateCSVShared,
} from '@shared/csv/buildRows.js'
import { sampleValue, fpSampleValue } from './sampleValue'
import { applyFilters } from '../data/responseStore.js'

export function generateCSV(surveyItems, responsesArray, survey = null, options = {}) {
  return generateCSVShared(surveyItems, responsesArray, survey, options)
}

/**
 * Paginate API responses, apply filters per page, and build CSV without
 * holding the full response set in memory.
 */
export async function generateCSVFromApiPages(surveyItems, survey, filters, fetchPage, options = {}) {
  let page = 1
  let total = Infinity
  let fetched = 0
  const allForKeys = []

  while (fetched < total) {
    const data = await fetchPage(page)
    total = data.total
    const batch = applyFilters(data.responses, filters)
    allForKeys.push(...batch)
    fetched += data.responses.length
    if (data.responses.length === 0) break
    page++
  }

  const includePassThrough = Boolean(options.includePassThrough)
  const panelKeys = includePassThrough ? collectPanelParamKeys(allForKeys) : []
  const { questions, fpCols, passKeys, headers } = buildCsvParts(surveyItems, survey, {
    panelKeys,
    includePassThrough,
  })
  let csv = rowsToCSV([headers])
  let rowIndex = 0
  for (const entry of allForKeys) {
    const lines = rowsToCSVLines([
      responseToRow(entry, rowIndex++, questions, fpCols, passKeys),
    ])
    csv += `\r\n${lines}`
  }
  return csv
}

/** Generate a template CSV (header row + one annotated example row). */
export function generateTemplateCSV(surveyItems, survey = null) {
  const { questions, fpCols, headers } = buildCsvParts(surveyItems, survey, {})

  const sampleRow = [
    'R001',
    new Date().toISOString(),
    'complete',
    ...questions.map(q => sampleValue(q)),
    ...fpCols.map(c => fpSampleValue(c.key)),
  ]

  return rowsToCSV([headers, sampleRow])
}
