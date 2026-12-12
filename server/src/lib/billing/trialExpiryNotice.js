/**
 * One-time platform-owner alert when an org's free trial period has ended.
 * Idempotent via organization.settings.trialExpiredNotifiedAt.
 */
import { isTrialExpired } from '../../../../shared/billing/subscriptionEnding.js'
import { planById } from './billingPlans.js'
import { notifyPlatformOwnersOfTrialExpired } from '../auth/accountLinks.js'

function settingsObject(settings) {
  return settings && typeof settings === 'object' ? settings : {}
}

export function readTrialExpiredNotifiedAt(settings) {
  const raw = settingsObject(settings).trialExpiredNotifiedAt
  return raw ? String(raw) : null
}

export function withTrialExpiredNotifiedAt(settings, iso) {
  const next = { ...settingsObject(settings) }
  if (iso) next.trialExpiredNotifiedAt = iso
  else delete next.trialExpiredNotifiedAt
  return next
}

/**
 * If the org trial is expired and owners have not been emailed yet, notify once.
 * Safe to call from overview / vendor paths (fail-soft on mail errors).
 */
export async function notifyTrialExpiredIfNeeded(app, {
  organizationId,
  organizationName,
  settings,
  subscription,
  contactName = null,
  contactEmail = null,
}) {
  if (!isTrialExpired(subscription)) {
    return { notified: false, settings, trialExpired: false }
  }

  if (readTrialExpiredNotifiedAt(settings)) {
    return { notified: false, settings, trialExpired: true }
  }

  const notifiedAt = new Date().toISOString()
  const nextSettings = withTrialExpiredNotifiedAt(settings, notifiedAt)
  await app.prisma.organization.update({
    where: { id: organizationId },
    data: { settings: nextSettings },
  })
  app.cache?.invalidateOrg?.(organizationId)

  const plan = planById(subscription.planId)
  try {
    await notifyPlatformOwnersOfTrialExpired(app, {
      organizationName,
      contactName,
      contactEmail,
      planName: plan?.name || subscription.planId,
      periodEnd: subscription.currentPeriodEnd?.toISOString?.()
        || subscription.currentPeriodEnd
        || null,
      notifiedAt,
    })
  } catch (err) {
    app.log?.warn?.({ err, organizationId }, 'trial expiry owner email failed')
  }

  return { notified: true, settings: nextSettings, trialExpired: true }
}
