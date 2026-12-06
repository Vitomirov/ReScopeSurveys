import {
  buildCsvParts,
  responseToRow,
  rowsToCSV,
  rowsToCSVLines,
  generateCSV as generateCSVShared,
} from '@shared/csv/buildRows.js'
import { sampleValue, fpSampleValue } from './sampleValue'
import { applyFilters } from '../data/responseStore.js'

export function generateCSV(surveyItems, responsesArray, survey = null) {
  return generateCSVShared(surveyItems, responsesArray, survey)
}

/**
 * Paginate API responses, apply filters per page, and build CSV without
 * holding the full response set in memory.
 */
export async function generateCSVFromApiPages(surveyItems, survey, filters, fetchPage) {
  const { questions, fpCols, headers } = buildCsvParts(surveyItems, survey)
  let csv = rowsToCSV([headers])
  let page = 1
  let total = Infinity
  let fetched = 0
  let rowIndex = 0

  while (fetched < total) {
    const data = await fetchPage(page)
    total = data.total
    const batch = applyFilters(data.responses, filters)
    if (batch.length) {
      const lines = rowsToCSVLines(
        batch.map(entry => responseToRow(entry, rowIndex++, questions, fpCols))
      )
      csv += '\r\n' + lines
    }
    fetched += data.responses.length
    if (data.responses.length === 0) break
    page++
  }

  return csv
}

/** Generate a template CSV (header row + one annotated example row). */
export function generateTemplateCSV(surveyItems, survey = null) {
  const { questions, fpCols, headers } = buildCsvParts(surveyItems, survey)

  const sampleRow = [
    'R001',
    new Date().toISOString(),
    'complete',
    ...questions.map(q => sampleValue(q)),
    ...fpCols.map(c => fpSampleValue(c.key)),
  ]

  return rowsToCSV([headers, sampleRow])
}
