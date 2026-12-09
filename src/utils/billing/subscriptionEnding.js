/** Client dismiss storage for trial/subscription ending reminders. */
export { getSubscriptionEndingReminder } from '@shared/billing/subscriptionEnding.js'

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
