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

/**
 * Normalize a company website for B2B signup qualification.
 * Accepts bare domains (`acme.com`) and full URLs; stores https when possible.
 */
export function normalizeOrganizationWebsite(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  if (!trimmed) {
    return { ok: false, error: 'Organization website is required.' }
  }

  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`

  let url
  try {
    url = new URL(withProtocol)
  } catch {
    return { ok: false, error: 'Enter a valid organization website (e.g. https://company.com).' }
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Organization website must be an http(s) URL.' }
  }

  const host = url.hostname.toLowerCase()
  if (!host || host === 'localhost' || !host.includes('.')) {
    return { ok: false, error: 'Enter a valid public website domain (e.g. company.com).' }
  }

  // Keep origin + path (no query/hash); strip trailing slash for stable storage.
  const path = url.pathname === '/' ? '' : url.pathname.replace(/\/$/, '')
  return { ok: true, website: `${url.origin}${path}` }
}

/**
 * Snapshot of the public signup form (never includes password).
 * Stored on org.settings so vendor UI/email stay aligned.
 */
export function buildSignupRequestSnapshot({
  name,
  email,
  website = null,
  intendedPlanId = null,
  requestedAt = new Date().toISOString(),
} = {}) {
  return {
    name: typeof name === 'string' ? name.trim() : '',
    email: typeof email === 'string' ? email.trim() : '',
    website: typeof website === 'string' && website.trim() ? website.trim() : null,
    intendedPlanId: intendedPlanId || null,
    requestedAt,
  }
}

/**
 * Read signup request fields from org.settings (+ org name).
 * Optional `adminUser` fills name/email for older pending orgs without a snapshot.
 */
export function accessRequestFromSettings(org, adminUser = null) {
  if (!org) return null
  const settings = org.settings && typeof org.settings === 'object' ? org.settings : {}
  const snap = settings.signupRequest && typeof settings.signupRequest === 'object'
    ? settings.signupRequest
    : null
  return {
    organizationName: org.name || '',
    name: snap?.name || adminUser?.name || '',
    email: snap?.email || adminUser?.email || '',
    website: snap?.website || null,
    intendedPlanId: snap?.intendedPlanId || settings.signupIntentPlanId || null,
    requestedAt: snap?.requestedAt || org.createdAt?.toISOString?.() || org.createdAt || null,
  }
}
