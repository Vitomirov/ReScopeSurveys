/**
 * Paginated CSV stream for a frozen export window (cheap RAM).
 */
import { Readable } from 'node:stream'
import {
  buildCsvParts,
  responseToRow,
  rowsToCSV,
  rowsToCSVLines,
} from '../../../../shared/csv/buildRows.js'
import { rowToEntry } from '../survey/response/rowToEntry.js'

const PAGE_SIZE = 200

function buildWhere({ organizationId, surveyId, windowFrom, windowTo, statuses }) {
  const where = { organizationId, surveyId }
  const timestamp = {}
  if (windowFrom) timestamp.gt = new Date(windowFrom)
  if (windowTo) timestamp.lte = new Date(windowTo)
  if (Object.keys(timestamp).length) where.timestamp = timestamp
  if (Array.isArray(statuses) && statuses.length) {
    where.status = { in: statuses }
  }
  return where
}

async function* iterateSurveyCsvChunks(prisma, {
  organizationId,
  surveyId,
  surveyItems,
  survey,
  windowFrom = null,
  windowTo = null,
  statuses = null,
}) {
  const { questions, fpCols, headers } = buildCsvParts(surveyItems, survey)
  yield rowsToCSV([headers])

  const where = buildWhere({
    organizationId, surveyId, windowFrom, windowTo, statuses,
  })

  let skip = 0
  let rowIndex = 0
  for (;;) {
    const rows = await prisma.response.findMany({
      where,
      orderBy: { timestamp: 'asc' },
      skip,
      take: PAGE_SIZE,
    })
    if (!rows.length) break

    const lines = rowsToCSVLines(
      rows.map(row => responseToRow(rowToEntry(row), rowIndex++, questions, fpCols)),
    )
    yield `\r\n${lines}`

    skip += rows.length
    if (rows.length < PAGE_SIZE) break
  }
}

export function createSurveyCsvStream(prisma, opts) {
  return Readable.from(iterateSurveyCsvChunks(prisma, opts))
}

export function csvFilename(surveyTitle, exportedAt = new Date()) {
  const base = String(surveyTitle || 'survey').replace(/\s+/g, '_').replace(/[^\w.-]+/g, '')
  const day = exportedAt.toISOString().slice(0, 10)
  return `${base || 'survey'}_${day}.csv`
}
