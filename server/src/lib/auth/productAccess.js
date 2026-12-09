/**
 * Builder is always available; panel is an explicit per-user add-on that still
 * requires an active Enterprise subscription. Platform owners never get panel.
 */
import { planDisplayName } from '../../../../shared/billing/planCatalog.js'
import { isEnterprisePlan } from '../../../../shared/urls/surveyUrl.js'
import { isPlatformOwnerRole } from './roles.js'
import { assertOrgActive } from '../billing/planEnforcement.js'

/** Builder is always included; panel is an Enterprise add-on. Legacy `panel` → both. */
export const PRODUCT_GRANTS = ['builder', 'both']

export function flagsFromGrant(grant) {
  if (grant === 'builder') return { canUseBuilder: true, canUsePanel: false }
  // `panel` alone is not offered — coerce to builder + panel.
  if (grant === 'both' || grant === 'panel') return { canUseBuilder: true, canUsePanel: true }
  return null
}

export function grantFromFlags(canUseBuilder, canUsePanel) {
  if (canUsePanel) return 'both'
  if (canUseBuilder !== false) return 'builder'
  return null
}

/** Live Enterprise check. Does not create a missing subscription row. */
export async function assertPanelAllowed(prisma, organizationId) {
  const active = await assertOrgActive(prisma, organizationId, { provision: false })
  if (!active.ok) return active
  if (!isEnterprisePlan(active.subscription.planId)) {
    return {
      ok: false,
      error: `Panel is included with the ${planDisplayName('enterprise')} plan.`,
      code: 'PANEL_NOT_INCLUDED',
    }
  }
  return { ok: true, subscription: active.subscription }
}

/**
 * Validate an invite or team-edit grant.
 * `grant` omitted means builder only, matching accounts created before this flag.
 */
export async function resolveProductGrant(prisma, organizationId, grant = 'builder') {
  const flags = flagsFromGrant(grant)
  if (!flags) {
    return { ok: false, error: 'Access must be builder, or builder and panel.', code: 'INVALID_GRANT' }
  }
  if (flags.canUsePanel) {
    const panel = await assertPanelAllowed(prisma, organizationId)
    if (!panel.ok) return panel
  }
  return { ok: true, ...flags }
}

/** Explicit stored grant only — role does not imply panel. */
export function hasPanelGrant(user) {
  if (!user || isPlatformOwnerRole(user.role)) return false
  return Boolean(user.canUsePanel)
}

/**
 * Session fields. Platform owners never receive the customer panel.
 * `panelAvailable` = org plan allows panel; `panelEnabled` = this user can open it.
 */
export async function loadProductSession(prisma, user) {
  const canUseBuilder = user.canUseBuilder !== false
  const panel = await assertPanelAllowed(prisma, user.organizationId)
  const granted = hasPanelGrant(user)
  return {
    canUseBuilder,
    canUsePanel: granted,
    panelEnabled: granted && panel.ok,
    panelAvailable: panel.ok,
  }
}
