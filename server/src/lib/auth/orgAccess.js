/**
 * Organization access approval (platform-owner gate).
 * Public signup creates orgs with settings.accessStatus = 'pending'.
 * Missing / 'approved' means the org may use the product (back-compat).
 */

export const ACCESS_PENDING_CODE = 'ACCESS_PENDING'
export const ACCESS_PENDING_ERROR =
  'Your organization is waiting for platform approval before you can sign in.'

/** @returns {'pending' | 'approved'} */
export function accessStatusFromSettings(settings) {
  if (settings && typeof settings === 'object' && settings.accessStatus === 'pending') {
    return 'pending'
  }
  return 'approved'
}

export function isOrgAccessApproved(settings) {
  return accessStatusFromSettings(settings) === 'approved'
}

/**
 * Live org settings check for session issuance.
 * @returns {{ ok: true, accessStatus: string } | { ok: false, error: string, code: string, accessStatus: string }}
 */
export async function assertOrgAccess(prisma, organizationId) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { settings: true },
  })
  if (!org) {
    return {
      ok: false,
      error: ACCESS_PENDING_ERROR,
      code: ACCESS_PENDING_CODE,
      accessStatus: 'pending',
    }
  }
  const accessStatus = accessStatusFromSettings(org.settings)
  if (accessStatus === 'pending') {
    return {
      ok: false,
      error: ACCESS_PENDING_ERROR,
      code: ACCESS_PENDING_CODE,
      accessStatus,
    }
  }
  return { ok: true, accessStatus }
}

/** Merge accessStatus into organization.settings (auth-owned key). */
export function withAccessStatus(settings, accessStatus) {
  const next = settings && typeof settings === 'object' ? { ...settings } : {}
  if (accessStatus === 'pending') next.accessStatus = 'pending'
  else next.accessStatus = 'approved'
  return next
}
