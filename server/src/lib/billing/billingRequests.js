/**
 * Out-of-platform plan change / cancel requests.
 * Stored on organization.settings.billingRequest until the platform owner
 * updates the subscription (or the org admin withdraws).
 */
import { catalogPlan, PLAN_CATALOG_IDS } from '../../../../shared/billing/planCatalog.js'
import { isFreeTrialPlan } from '../../../../shared/billing/planFeatures.js'

export const BILLING_REQUEST_TYPES = new Set(['change_plan', 'cancel'])

function settingsObject(settings) {
  return settings && typeof settings === 'object' ? settings : {}
}

/** @returns {object | null} pending request only */
export function readBillingRequest(settings) {
  const raw = settingsObject(settings).billingRequest
  if (!raw || typeof raw !== 'object') return null
  if (raw.status !== 'pending') return null
  if (!BILLING_REQUEST_TYPES.has(raw.type)) return null
  return {
    type: raw.type,
    targetPlanId: raw.type === 'change_plan' ? (raw.targetPlanId || null) : null,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : null,
    status: 'pending',
    requestedAt: raw.requestedAt || null,
    requestedBy: raw.requestedBy && typeof raw.requestedBy === 'object'
      ? {
          userId: raw.requestedBy.userId || null,
          name: raw.requestedBy.name || null,
          email: raw.requestedBy.email || null,
        }
      : null,
  }
}

/** Serialize for API clients (adds target plan name when present). */
export function serializeBillingRequest(settings) {
  const request = readBillingRequest(settings)
  if (!request) return null
  const plan = request.targetPlanId ? catalogPlan(request.targetPlanId) : null
  return {
    ...request,
    targetPlanName: plan?.name || null,
  }
}

/** Merge or clear settings.billingRequest. Pass null to clear. */
export function withBillingRequest(settings, request) {
  const next = { ...settingsObject(settings) }
  if (request == null) {
    delete next.billingRequest
    return next
  }
  next.billingRequest = request
  return next
}

/**
 * Validate and build a pending billingRequest row for settings.
 * @returns {{ ok: true, request: object } | { ok: false, error: string, code: string }}
 */
export function buildBillingRequest({
  type,
  targetPlanId = null,
  note = null,
  user,
  currentPlanId = null,
  requestedAt = new Date().toISOString(),
} = {}) {
  if (!BILLING_REQUEST_TYPES.has(type)) {
    return { ok: false, error: 'Invalid request type.', code: 'INVALID_REQUEST' }
  }

  let resolvedTarget = null
  if (type === 'change_plan') {
    if (!targetPlanId || typeof targetPlanId !== 'string') {
      return { ok: false, error: 'Choose a plan to request.', code: 'PLAN_REQUIRED' }
    }
    if (!PLAN_CATALOG_IDS.includes(targetPlanId) || isFreeTrialPlan(targetPlanId)) {
      return { ok: false, error: 'That plan cannot be requested.', code: 'INVALID_PLAN' }
    }
    if (currentPlanId && targetPlanId === currentPlanId) {
      return { ok: false, error: 'You are already on this plan.', code: 'SAME_PLAN' }
    }
    resolvedTarget = targetPlanId
  }

  const trimmedNote = typeof note === 'string' ? note.trim() : ''
  if (trimmedNote.length > 500) {
    return { ok: false, error: 'Note must be 500 characters or fewer.', code: 'NOTE_TOO_LONG' }
  }

  return {
    ok: true,
    request: {
      type,
      targetPlanId: resolvedTarget,
      note: trimmedNote || null,
      status: 'pending',
      requestedAt,
      requestedBy: {
        userId: user?.id || user?.userId || null,
        name: user?.name || null,
        email: user?.email || null,
      },
    },
  }
}

/**
 * Persist a billing request (or null to clear).
 * Pass `existingSettings` when the caller already loaded the org row.
 */
export async function saveBillingRequest(prisma, organizationId, request, existingSettings) {
  let settingsBase = existingSettings
  if (settingsBase === undefined) {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    })
    if (!org) return { ok: false, error: 'Organization not found.', code: 'NOT_FOUND' }
    settingsBase = org.settings
  }

  const settings = withBillingRequest(settingsBase, request)
  await prisma.organization.update({
    where: { id: organizationId },
    data: { settings },
  })
  return { ok: true, billingRequest: serializeBillingRequest(settings), settings }
}

export async function clearBillingRequest(prisma, organizationId, existingSettings) {
  return saveBillingRequest(prisma, organizationId, null, existingSettings)
}
