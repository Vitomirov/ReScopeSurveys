import test from 'node:test'
import assert from 'node:assert/strict'
import { generateCSV } from '../../../shared/csv/buildRows.js'

test('generateCSV uses Builder columns and omits pass-through by default', () => {
  const surveyItems = [
    { itemType: 'question', id: 'q1', text: 'Favorite color' },
    { itemType: 'question', id: 'q2', text: 'Age band' },
  ]
  const responses = [
    {
      id: 'r1',
      timestamp: '2026-01-01T00:00:00.000Z',
      status: 'complete',
      responses: { q1: 'Blue', q2: '25-34' },
      companions: {},
      panelParams: { pid: 'p1', rid: '1234567', age: '30' },
    },
  ]
  const csv = generateCSV(surveyItems, responses, {})
  const cols = csv.split('\r\n')[0].replace(/^\uFEFF/, '').split(',')

  const statusIdx = cols.indexOf('Status')
  const q1Idx = cols.indexOf('Builder: Favorite color')
  const q2Idx = cols.indexOf('Builder: Age band')
  assert.ok(statusIdx >= 0)
  assert.ok(q1Idx > statusIdx && q2Idx > q1Idx)
  assert.equal(cols.includes('Panel: pid'), false)
  assert.equal(cols.includes('Pass-through: pid'), false)
})

test('generateCSV appends Pass-through block when requested', () => {
  const surveyItems = [{ itemType: 'question', id: 'q1', text: 'Q' }]
  const responses = [
    {
      id: 'r1',
      status: 'complete',
      responses: { q1: 'x' },
      companions: {},
      panelParams: { z_key: '1', pid: 'p1' },
    },
  ]
  const csv = generateCSV(surveyItems, responses, {}, { includePassThrough: true })
  const cols = csv.split('\r\n')[0].replace(/^\uFEFF/, '').split(',')
  const builderIdx = cols.indexOf('Builder: Q')
  const pidIdx = cols.indexOf('Pass-through: pid')
  const zIdx = cols.indexOf('Pass-through: z_key')
  assert.ok(builderIdx >= 0 && pidIdx > builderIdx && zIdx > pidIdx)
})