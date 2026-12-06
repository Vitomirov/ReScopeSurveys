import { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { X } from 'lucide-react'
import { useApi } from '@/config/api'
import { fetchBillingOverview } from '@/api/platform/billing'
import { AUTH_BILLING } from '@/constants/auth/authCopy'
import { canViewBilling } from '@/utils/platform/permissions'
import {
  getSubscriptionEndingReminder,
  subscriptionEndingStorageKey,
  readSubscriptionEndingDismissed,
  writeSubscriptionEndingDismissed,
} from '@/utils/billing/subscriptionEnding'

const BillingPanel = lazy(() =>
  import('@/components/dashboard/platform/BillingPanel.jsx').then(m => ({ default: m.BillingPanel })),
)

function noticeCopy(reminder) {
  switch (reminder.kind) {
    case 'trial_expired':
      return {
        title: AUTH_BILLING.endingTrialExpiredTitle,
        body: AUTH_BILLING.endingTrialExpiredBody,
      }
    case 'past_due':
      return {
        title: AUTH_BILLING.endingPastDueTitle,
        body: AUTH_BILLING.endingPastDueBody,
      }
    case 'canceled':
      return {
        title: AUTH_BILLING.endingCanceledTitle,
        body: AUTH_BILLING.endingCanceledBody(reminder.daysLeft),
      }
    case 'trial_ending':
    default:
      return {
        title: AUTH_BILLING.endingTrialTitle,
        body: AUTH_BILLING.endingTrialBody(reminder.daysLeft),
      }
  }
}

/**
 * Full-screen reminder when trial/subscription is ending — shown while logged in
 * for org admins (billing viewers), across dashboard/builder/preview.
 */
export function SubscriptionEndingNotice({ session }) {
  const [open, setOpen] = useState(false)
  const [reminder, setReminder] = useState(null)
  const [overview, setOverview] = useState(null)
  const [showBilling, setShowBilling] = useState(false)
  const overviewRef = useRef(null)
  overviewRef.current = overview

  useEffect(() => {
    if (!useApi || !canViewBilling(session)) return undefined

    let alive = true
    fetchBillingOverview()
      .then((data) => {
        if (!alive) return
        const next = getSubscriptionEndingReminder(data?.subscription)
        if (!next) return
        const key = subscriptionEndingStorageKey(session.organizationId, data.subscription)
        if (readSubscriptionEndingDismissed(key, { persist: next.persistDismiss })) return
        setOverview(data)
        setReminder(next)
        setOpen(true)
      })
      .catch(() => {
        /* billing may be unavailable; fail closed (no notice) */
      })

    return () => { alive = false }
  }, [session?.organizationId, session?.role])

  if (!open || !reminder) return null

  const copy = noticeCopy(reminder)
  const tone = reminder.severity === 'critical' || reminder.severity === 'urgent'
    ? 'border-amber-200'
    : 'border-ink-200'

  const dismiss = () => {
    setOpen(false)
    if (overview?.subscription) {
      writeSubscriptionEndingDismissed(
        subscriptionEndingStorageKey(session.organizationId, overview.subscription),
        { persist: reminder.persistDismiss },
      )
    }
  }

  const applyOverview = (nextOverview) => {
    setOverview(nextOverview)
    const next = getSubscriptionEndingReminder(nextOverview?.subscription)
    if (!next) {
      setShowBilling(false)
      setOpen(false)
      setReminder(null)
      return
    }
    setReminder(next)
  }

  if (showBilling) {
    return (
      <Suspense fallback={null}>
        <BillingPanel
          initialOverview={overview}
          onOverviewChange={applyOverview}
          onClose={() => {
            setShowBilling(false)
            const next = getSubscriptionEndingReminder(overviewRef.current?.subscription)
            if (!next) {
              setOpen(false)
              setReminder(null)
            }
          }}
        />
      </Suspense>
    )
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subscription-ending-title"
    >
      <button
        type="button"
        className="absolute inset-0 border-0 bg-ink-900/45 cursor-pointer"
        aria-label={AUTH_BILLING.endingNoticeDismiss}
        onClick={dismiss}
      />
      <div className={`relative w-full max-w-md rounded-2xl border bg-white shadow-2xl p-6 sm:p-7 ${tone}`}>
        <button
          type="button"
          className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-700"
          onClick={dismiss}
          aria-label={AUTH_BILLING.endingNoticeDismiss}
        >
          <X size={18} strokeWidth={2.25} aria-hidden />
        </button>
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-brand-700 mb-1.5">
          {AUTH_BILLING.endingNoticeEyebrow}
        </p>
        <h2 id="subscription-ending-title" className="text-xl font-semibold text-ink-900 pr-8 leading-snug">
          {copy.title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-600">{copy.body}</p>
        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button type="button" className="btn-secondary px-4 py-2.5 text-sm" onClick={dismiss}>
            {AUTH_BILLING.endingNoticeGotIt}
          </button>
          <button
            type="button"
            className="btn-primary px-4 py-2.5 text-sm"
            onClick={() => setShowBilling(true)}
          >
            {AUTH_BILLING.endingNoticeManage}
          </button>
        </div>
      </div>
    </div>
  )
}

export default SubscriptionEndingNotice
