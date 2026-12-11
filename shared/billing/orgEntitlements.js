// ─── Per-org Agency add-ons (organization.settings.entitlements) ─────────────
import { isEnterprisePlan } from '../urls/surveyUrl.js'

function boolFromSettings(value, defaultValue) {
  if (typeof value === 'boolean') return value
  return defaultValue
}

export function readOrgEntitlements(settings) {
  const ent =
    settings && typeof settings === 'object' && settings.entitlements && typeof settings.entitlements === 'object'
      ? settings.entitlements
      : {}
  return {
    panelIncluded: boolFromSettings(ent.panelIncluded, false),
    customAutoExportIncluded: boolFromSettings(ent.customAutoExportIncluded, false),
  }
}

export function patchOrgEntitlements(settings, partial = {}) {
  const base = settings && typeof settings === 'object' ? { ...settings } : {}
  const prev = readOrgEntitlements(base)
  const next = {
    ...prev,
    ...(partial.panelIncluded !== undefined ? { panelIncluded: Boolean(partial.panelIncluded) } : {}),
    ...(partial.customAutoExportIncluded !== undefined
      ? { customAutoExportIncluded: Boolean(partial.customAutoExportIncluded) }
      : {}),
  }
  base.entitlements = next
  return base
}

export function agencyEntitlementsAvailable(planId) {
  return isEnterprisePlan(planId)
}

/** Plan + org flag → panel module available for grants. */
export function panelAvailableForOrg(planId, settings) {
  if (!agencyEntitlementsAvailable(planId)) return false
  return readOrgEntitlements(settings).panelIncluded
}

/** Plan + org flag → Custom automated export preset allowed. */
export function customAutoExportAllowedForOrg(planId, settings) {
  if (!agencyEntitlementsAvailable(planId)) return false
  return readOrgEntitlements(settings).customAutoExportIncluded
}