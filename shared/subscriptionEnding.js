/** Trial / subscription ending reminders — shared by SPA and API owner alerts. */

/** Org-admin reminder window: every day from this many days left through expiry day. */
export const SUBSCRIPTION_ENDING_WARN_DAYS = 7

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Whole days until period end (negative when already past). */
export function daysUntilPeriodEnd(currentPeriodEnd, now = Date.now()) {
  if (!currentPeriodEnd) return null
  const end = new Date(currentPeriodEnd).getTime()
  if (Number.isNaN(end)) return null
  return Math.ceil((end - now) / MS_PER_DAY)
}

export function isTrialExpired(subscription, now = Date.now()) {
  if (!subscription || subscription.status !== 'trialing') return false
  const daysLeft = daysUntilPeriodEnd(subscription.currentPeriodEnd, now)
  return daysLeft != null && daysLeft < 0
}

/**
 * @returns {null | {
 *   kind: 'trial_ending' | 'trial_expired' | 'past_due' | 'canceled',
 *   severity: 'warning' | 'critical',
 *   daysLeft: number | null,
 *   persistDismiss: boolean,
 * }}
 */
export function getSubscriptionEndingReminder(subscription, now = Date.now()) {
  if (!subscription?.status) return null

  const daysLeft = daysUntilPeriodEnd(subscription.currentPeriodEnd, now)
  const { status } = subscription

  if (status === 'past_due') {
    return { kind: 'past_due', severity: 'critical', daysLeft, persistDismiss: false }
  }

  if (status === 'canceled') {
    return { kind: 'canceled', severity: 'critical', daysLeft, persistDismiss: false }
  }

  if (status === 'trialing') {
    if (daysLeft == null) return null
    if (daysLeft < 0) {
      return { kind: 'trial_expired', severity: 'critical', daysLeft, persistDismiss: false }
    }
    if (daysLeft <= SUBSCRIPTION_ENDING_WARN_DAYS) {
      return {
        kind: 'trial_ending',
        severity: daysLeft <= 3 ? 'critical' : 'warning',
        daysLeft,
        persistDismiss: true,
      }
    }
  }

  return null
}
