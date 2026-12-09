/**
 * Panel redirect param passthrough
 * Run: node --test scripts/tests/unit/external-redirect-params.test.mjs
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  readInboundQueryParams,
  appendInboundParams,
  buildPanelRedirectUrl,
  isSafeExternalUrl,
} from '../../../src/utils/survey/engines/externalRedirectEngine.js'

test('readInboundQueryParams uses location.search', () => {
  const params = readInboundQueryParams({ search: '?pid=1&uid=abc', hash: '' })
  assert.equal(params.get('pid'), '1')
  assert.equal(params.get('uid'), 'abc')
})

test('readInboundQueryParams falls back to hash query when search empty', () => {
  const params = readInboundQueryParams({
    search: '',
    hash: '#/take/survey-id?pid=2&rid=xyz',
  })
  assert.equal(params.get('pid'), '2')
  assert.equal(params.get('rid'), 'xyz')
})

test('appendInboundParams leaves base unchanged when inbound empty', () => {
  const base = 'https://panel.example/complete'
  assert.equal(appendInboundParams(base, new URLSearchParams()), base)
})

test('appendInboundParams appends missing inbound keys', () => {
  const out = appendInboundParams(
    'https://panel.example/complete?status=1',
    new URLSearchParams('pid=9&status=override'),
  )
  const parsed = new URL(out)
  assert.equal(parsed.searchParams.get('status'), '1')
  assert.equal(parsed.searchParams.get('pid'), '9')
})

test('appendInboundParams replaces placeholder uid', () => {
  const out = appendInboundParams(
    'https://panel.example/complete?uid=[USER_ID]',
    new URLSearchParams('uid=abc'),
  )
  assert.equal(new URL(out).searchParams.get('uid'), 'abc')
})

test('buildPanelRedirectUrl returns null for empty base', () => {
  assert.equal(buildPanelRedirectUrl('', new URLSearchParams('a=1')), null)
  assert.equal(buildPanelRedirectUrl('   ', new URLSearchParams()), null)
})

test('appendInboundParams rejects non-http(s) after merge', () => {
  assert.equal(
    appendInboundParams('javascript:alert(1)', new URLSearchParams('x=1')),
    null,
  )
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false)
})