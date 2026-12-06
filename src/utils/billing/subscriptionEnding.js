/** When to remind org admins that trial / subscription access is ending. */

export const SUBSCRIPTION_ENDING_WARN_DAYS = 7

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Whole days until period end (negative when already past). */
export function daysUntilPeriodEnd(currentPeriodEnd, now = Date.now()) {
  if (!currentPeriodEnd) return null
  const end = new Date(currentPeriodEnd).getTime()
  if (Number.isNaN(end)) return null
  return Math.ceil((end - now) / MS_PER_DAY)
}

/**
 * @returns {null | {
 *   kind: 'trial_ending' | 'trial_expired' | 'past_due' | 'canceled',
 *   severity: 'warning' | 'urgent' | 'critical',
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
        severity: daysLeft <= 3 ? 'urgent' : 'warning',
        daysLeft,
        persistDismiss: true,
      }
    }
  }

  return null
}

export function subscriptionEndingStorageKey(organizationId, subscription) {
  const end = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toISOString().slice(0, 10)
    : 'none'
  return `rescope.subscriptionEndingDismissed:${organizationId || 'org'}:${subscription?.status || 'unknown'}:${end}`
}

export function readSubscriptionEndingDismissed(key, { persist }) {
  try {
    const store = persist ? localStorage : sessionStorage
    return store.getItem(key) === '1'
  } catch {
    return false
  }
}

export function writeSubscriptionEndingDismissed(key, { persist }) {
  try {
    const store = persist ? localStorage : sessionStorage
    store.setItem(key, '1')
  } catch {
    /* ignore */
  }
}
