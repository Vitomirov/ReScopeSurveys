import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCombinedCsvString } from '../../../shared/csv/buildRows.js'

test('buildCombinedCsvString orders Panel profile, Builder, then Panel joiner', () => {
  const surveyItems = [
    { itemType: 'question', id: 'q1', text: 'Color' },
  ]
  const survey = {}
  const entries = [
    {
      id: 'r1',
      timestamp: '2026-01-01T00:00:00.000Z',
      status: 'complete',
      responses: { q1: 'Red' },
      companions: {},
      panelParams: { pid: 'p1', rid: '1234567' },
    },
  ]
  const panelMeta = {
    exportKeys: ['core:email', 'joiner:industry'],
    columnHeaders: {
      'core:email': 'Account: email',
      'joiner:industry': 'Panel: industry',
    },
    rows: {
      r1: {
        match: true,
        values: { 'core:email': 'a@example.com', 'joiner:industry': 'Tech' },
      },
    },
  }
  const csv = buildCombinedCsvString(surveyItems, survey, entries, panelMeta)
  const headerLine = csv.split('\r\n')[0].replace(/^\uFEFF/, '')
  const cols = headerLine.split(',')

  const matchIdx = cols.indexOf('Panel: match')
  const emailIdx = cols.indexOf('Account: email')
  const builderIdx = cols.indexOf('Builder: Color')
  const industryIdx = cols.indexOf('Panel: industry')

  assert.ok(matchIdx >= 0 && emailIdx > matchIdx)
  assert.ok(builderIdx > emailIdx)
  assert.ok(industryIdx > builderIdx)
  assert.match(csv, /Yes,a@example.com,.*Tech/)
  assert.equal(csv.includes('Panel: pid'), false)
  assert.equal(csv.includes('Pass-through:'), false)
})

test('buildCombinedCsvString orders core profile keys before joiner', () => {
  const panelMeta = {
    exportKeys: ['joiner:city', 'core:lastName', 'core:firstName', 'core:email'],
    columnHeaders: {
      'core:firstName': 'Account: firstName',
      'core:lastName': 'Account: lastName',
      'core:email': 'Account: email',
      'joiner:city': 'Panel: city',
    },
    rows: {
      r1: {
        match: true,
        values: {
          'core:firstName': 'A',
          'core:lastName': 'B',
          'core:email': 'a@b.com',
          'joiner:city': 'London',
        },
      },
    },
  }
  const csv = buildCombinedCsvString(
    [{ itemType: 'question', id: 'q1', text: 'X' }],
    {},
    [{
      id: 'r1',
      timestamp: '2026-01-01T00:00:00.000Z',
      status: 'complete',
      responses: { q1: 'y' },
      companions: {},
    }],
    panelMeta,
  )
  const cols = csv.split('\r\n')[0].replace(/^\uFEFF/, '').split(',')
  assert.ok(cols.indexOf('Account: firstName') < cols.indexOf('Account: lastName'))
  assert.ok(cols.indexOf('Account: email') < cols.indexOf('Builder: X'))
  assert.ok(cols.indexOf('Builder: X') < cols.indexOf('Panel: city'))
})

test('buildCombinedCsvString can append Pass-through columns', () => {
  const entries = [{
    id: 'r1',
    timestamp: '2026-01-01T00:00:00.000Z',
    status: 'complete',
    responses: { q1: 'y' },
    companions: {},
    panelParams: { pid: 'p1', rid: '99' },
  }]
  const csv = buildCombinedCsvString(
    [{ itemType: 'question', id: 'q1', text: 'X' }],
    {},
    entries,
    { exportKeys: [], columnHeaders: {}, rows: { r1: { match: false, values: {} } } },
    { includePassThrough: true },
  )
  const cols = csv.split('\r\n')[0].replace(/^\uFEFF/, '').split(',')
  assert.ok(cols.includes('Pass-through: pid'))
  assert.ok(cols.indexOf('Pass-through: pid') > cols.indexOf('Builder: X'))
})