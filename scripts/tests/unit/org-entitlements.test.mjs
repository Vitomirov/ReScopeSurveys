import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  customAutoExportAllowedForOrg,
  panelAvailableForOrg,
  patchOrgEntitlements,
  readOrgEntitlements,
} from '../../../shared/billing/orgEntitlements.js'
import { sanitizeAutoExportForEntitlements } from '../../../shared/exports/autoExport.js'

describe('readOrgEntitlements', () => {
  it('defaults panel and custom export off', () => {
    assert.deepEqual(readOrgEntitlements(null), {
      panelIncluded: false,
      customAutoExportIncluded: false,
    })
    assert.deepEqual(readOrgEntitlements({}), {
      panelIncluded: false,
      customAutoExportIncluded: false,
    })
  })

  it('reads stored flags', () => {
    const settings = {
      entitlements: { panelIncluded: false, customAutoExportIncluded: true },
    }
    assert.deepEqual(readOrgEntitlements(settings), {
      panelIncluded: false,
      customAutoExportIncluded: true,
    })
  })
})

describe('patchOrgEntitlements', () => {
  it('merges without mutating unrelated settings', () => {
    const next = patchOrgEntitlements({ signupRequest: { x: 1 } }, { customAutoExportIncluded: true })
    assert.equal(next.signupRequest.x, 1)
    assert.equal(next.entitlements.customAutoExportIncluded, true)
    assert.equal(next.entitlements.panelIncluded, false)
  })
})

describe('panelAvailableForOrg', () => {
  it('requires enterprise plan and panelIncluded', () => {
    assert.equal(panelAvailableForOrg('starter', {}), false)
    assert.equal(panelAvailableForOrg('enterprise', {}), false)
    assert.equal(
      panelAvailableForOrg('enterprise', { entitlements: { panelIncluded: true } }),
      true,
    )
    assert.equal(
      panelAvailableForOrg('enterprise', { entitlements: { panelIncluded: false } }),
      false,
    )
  })
})

describe('customAutoExportAllowedForOrg', () => {
  it('requires enterprise plan and custom flag', () => {
    assert.equal(customAutoExportAllowedForOrg('enterprise', {}), false)
    assert.equal(
      customAutoExportAllowedForOrg('enterprise', { entitlements: { customAutoExportIncluded: true } }),
      true,
    )
  })
})

describe('sanitizeAutoExportForEntitlements', () => {
  it('coerces custom preset to smart when not allowed', () => {
    const raw = { enabled: true, preset: 'custom', quietMinutes: 5, maxWaitMinutes: 10 }
    const stored = sanitizeAutoExportForEntitlements(raw, { allowCustom: false })
    assert.equal(stored.preset, 'smart')
    assert.equal(stored.quietMinutes, undefined)
  })

  it('keeps custom when allowed', () => {
    const raw = { enabled: true, preset: 'custom', quietMinutes: 5, maxWaitMinutes: 10 }
    const stored = sanitizeAutoExportForEntitlements(raw, { allowCustom: true })
    assert.equal(stored.preset, 'custom')
    assert.equal(stored.quietMinutes, 5)
    assert.equal(stored.maxWaitMinutes, 10)
  })
})