/**
 * Agency plan + org entitlement gate for Custom automated export preset.
 */
import { planDisplayName } from '../../../../shared/billing/planCatalog.js'
import { loadOrgEntitlementContext } from '../billing/orgEntitlements.js'
import { assertEmailExportAllowed } from './assertEmailExport.js'

export async function assertCustomAutoExportAllowed(prisma, organizationId) {
  const email = await assertEmailExportAllowed(prisma, organizationId)
  if (!email.ok) return email

  const ctx = await loadOrgEntitlementContext(prisma, organizationId, { provision: false })
  if (!ctx.ok) return ctx
  if (!ctx.customAutoExportAllowed) {
    return {
      ok: false,
      error:
        `Custom automated export schedules are enabled by contract for ${planDisplayName('enterprise')} customers. Contact support@rescopesurveys.com.`,
      code: 'CUSTOM_AUTO_EXPORT_NOT_INCLUDED',
    }
  }
  return { ok: true, subscription: ctx.subscription }
}