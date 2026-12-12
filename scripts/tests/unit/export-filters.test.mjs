/**
 * Export filter window resolution and normalization.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeExportStatuses,
  normalizeExportDateFields,
  resolveExportWindow,
  capExportWindowEnd,
  responseMatchesExportFilters,
} from '../../../shared/exports/exportFilters.js'

test('normalizeExportStatuses strips invalid values', () => {
  assert.deepEqual(
    normalizeExportStatuses(['complete', 'bogus', 'dnc']),
    ['complete', 'dnc'],
  )
  assert.deepEqual(normalizeExportStatuses(null), [])
})

test('normalizeExportDateFields keeps YYYY-MM-DD only', () => {
  assert.deepEqual(
    normalizeExportDateFields({ dateFrom: '2026-08-01', dateTo: 'not-a-date' }),
    { dateFrom: '2026-08-01', dateTo: '' },
  )
})

test('resolveExportWindow default uses last export through now', () => {
  const last = new Date('2026-08-01T10:00:00.000Z')
  const now = new Date('2026-08-02T10:00:00.000Z')
  const w = resolveExportWindow({ lastExportAt: last, now })
  assert.equal(w.windowFrom?.toISOString(), last.toISOString())
  assert.equal(w.windowTo.toISOString(), now.toISOString())
  assert.equal(w.fromInclusive, false)
})

test('resolveExportWindow since-export preset with optional dateTo', () => {
  const last = new Date('2026-08-01T10:00:00.000Z')
  const now = new Date('2026-08-10T10:00:00.000Z')
  const w = resolveExportWindow({
    lastExportAt: last,
    sinceLastExport: last.toISOString(),
    dateTo: '2026-08-05',
    now,
  })
  assert.equal(w.windowFrom?.toISOString(), last.toISOString())
  assert.equal(w.fromInclusive, false)
  assert.ok(w.windowTo.getTime() <= now.getTime())
})

test('resolveExportWindow calendar-only open-ended dateTo', () => {
  const now = new Date('2026-08-10T12:00:00.000Z')
  const w = resolveExportWindow({ dateFrom: '2026-08-01', now })
  assert.equal(w.fromInclusive, true)
  assert.equal(w.windowTo.toISOString(), now.toISOString())
})

test('resolveExportWindow allTime ignores last export', () => {
  const last = new Date('2026-08-01T10:00:00.000Z')
  const now = new Date('2026-08-10T12:00:00.000Z')
  const w = resolveExportWindow({ lastExportAt: last, allTime: true, now })
  assert.equal(w.windowFrom, null)
  assert.equal(w.windowTo.toISOString(), now.toISOString())
})

test('capExportWindowEnd limits windowTo', () => {
  const now = new Date('2026-08-10T12:00:00.000Z')
  const cap = new Date('2026-08-05T12:00:00.000Z')
  const w = capExportWindowEnd(resolveExportWindow({ dateFrom: '2026-08-01', now }), cap)
  assert.equal(w.windowTo.toISOString(), cap.toISOString())
})

test('responseMatchesExportFilters combines status and since-last', () => {
  const last = '2026-08-01T10:00:00.000Z'
  assert.equal(
    responseMatchesExportFilters(
      { status: 'complete', timestamp: '2026-08-02T10:00:00.000Z' },
      { statuses: ['complete'], sinceLastExport: last },
    ),
    true,
  )
  assert.equal(
    responseMatchesExportFilters(
      { status: 'partial', timestamp: '2026-08-02T10:00:00.000Z' },
      { statuses: ['complete'], sinceLastExport: last },
    ),
    false,
  )
})