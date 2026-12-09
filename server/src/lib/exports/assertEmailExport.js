/**
 * Enterprise plan gate for automated since-last-export email.
 */
import { planDisplayName } from '../../../../shared/billing/planCatalog.js'
import { canUseEmailExport } from '../../../../shared/billing/planFeatures.js'
import { assertOrgActive } from '../billing/planEnforcement.js'

export async function assertEmailExportAllowed(prisma, organizationId) {
  const active = await assertOrgActive(prisma, organizationId, { provision: false })
  if (!active.ok) return active
  if (!canUseEmailExport(active.subscription.planId)) {
    return {
      ok: false,
      error: `Automated email export is included with the ${planDisplayName('enterprise')} plan.`,
      code: 'EMAIL_EXPORT_NOT_INCLUDED',
    }
  }
  return { ok: true, subscription: active.subscription }
}
