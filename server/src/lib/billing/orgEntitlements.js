/**
 * Load organization.settings.entitlements with subscription context.
 */
import { assertOrgActive } from './planEnforcement.js'
import {
  customAutoExportAllowedForOrg,
  panelAvailableForOrg,
  readOrgEntitlements,
} from '../../../../shared/billing/orgEntitlements.js'

export async function loadOrgEntitlementContext(prisma, organizationId, { provision = false } = {}) {
  const [active, org] = await Promise.all([
    assertOrgActive(prisma, organizationId, { provision }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    }),
  ])
  if (!active.ok) return active
  if (!org) {
    return { ok: false, error: 'Organization not found.', code: 'ORG_NOT_FOUND' }
  }
  const entitlements = readOrgEntitlements(org.settings)
  const planId = active.subscription.planId
  return {
    ok: true,
    subscription: active.subscription,
    settings: org.settings,
    entitlements,
    panelAvailable: panelAvailableForOrg(planId, org.settings),
    customAutoExportAllowed: customAutoExportAllowedForOrg(planId, org.settings),
  }
}