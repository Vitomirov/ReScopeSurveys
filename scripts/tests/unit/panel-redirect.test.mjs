/**
 * Panel redirect settings + param helpers
 * Run: node --test scripts/tests/unit/panel-redirect.test.mjs
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizePanelRedirectUrlInput,
  validatePanelRedirectUrl,
  getPanelRedirectSettingsErrors,
  panelParamsFromSearchParams,
  sanitizePanelParams,
  isPanelParamPlaceholder,
  mergeInboundParams,
} from '../../../shared/panel/panelRedirect.js'

test('normalizePanelRedirectUrlInput unwraps markdown links', () => {
  assert.equal(
    normalizePanelRedirectUrlInput('[link](https://panel.example/x)'),
    'https://panel.example/x',
  )
})

test('validatePanelRedirectUrl rejects stray brackets without URL', () => {
  const v = validatePanelRedirectUrl('[not a url]')
  assert.equal(v.ok, false)
})

test('getPanelRedirectSettingsErrors flags invalid maxCompletes', () => {
  const errors = getPanelRedirectSettingsErrors({
    completeRedirectUrl: 'https://ok.example/c',
    maxCompletes: 1.5,
  })
  assert.ok(errors.maxCompletes)
})

test('panelParamsFromSearchParams captures invitation keys', () => {
  const p = new URLSearchParams('pid=1&tid=abc')
  assert.deepEqual(panelParamsFromSearchParams(p), { pid: '1', tid: 'abc' })
})

test('sanitizePanelParams clamps size', () => {
  const huge = Object.fromEntries(
    Array.from({ length: 40 }, (_, i) => [`k${i}`, 'v']),
  )
  assert.equal(Object.keys(sanitizePanelParams(huge)).length, 32)
})

test('isPanelParamPlaceholder detects bracket tokens', () => {
  assert.equal(isPanelParamPlaceholder('[USER_ID]'), true)
  assert.equal(isPanelParamPlaceholder('real-id'), false)
})

test('mergeInboundParams replaces placeholder query values', () => {
  const out = mergeInboundParams(
    'https://panel.example/r?uid=[USER_ID]',
    new URLSearchParams('uid=live-9'),
  )
  assert.equal(new URL(out).searchParams.get('uid'), 'live-9')
})