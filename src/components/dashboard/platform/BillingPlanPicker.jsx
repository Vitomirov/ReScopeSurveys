import { useState } from 'react'
import { Check } from 'lucide-react'
import { AUTH_BILLING } from '@/constants/auth/authCopy'
import { planBillingPresentation } from '@shared/billing/planCatalog.js'
import { CatalogPlanPrice, formatCatalogPriceLine } from '@/components/shared/billing/CatalogPlanPrice.jsx'

function formatSurveyLimit(maxSurveys) {
  if (maxSurveys == null) return 'Unlimited surveys'
  return `${maxSurveys} survey${maxSurveys === 1 ? '' : 's'}`
}

function gridColsClass(count) {
  if (count <= 1) return 'md:grid-cols-1 md:max-w-xs'
  if (count === 2) return 'md:grid-cols-2'
  return 'md:grid-cols-3'
}

function PlanCard({ option, changing, onSelect }) {
  const { planId, warnings } = option
  const copy = planBillingPresentation(planId)
  if (!copy) return null

  return (
    <div className="flex flex-col h-full rounded-xl border border-ink-100 bg-white p-3 transition-colors">
      <div className="mb-2.5">
        <h4 className="text-sm font-bold text-ink-800 leading-tight">{copy.name}</h4>
        <div className="mt-1">
          <CatalogPlanPrice price={copy.price} variant="billing" />
        </div>
        {copy.pricingNote ? (
          <p className="text-[10px] text-ink-400 mt-1 leading-snug">{copy.pricingNote}</p>
        ) : null}
        <p className="text-[11px] text-ink-400 mt-0.5 leading-snug">
          {copy.seats} seat{copy.seats === 1 ? '' : 's'} · {formatSurveyLimit(copy.maxSurveys)}
        </p>
      </div>

      <ul className="space-y-1 mb-3 flex-1">
        {copy.highlights.map(item => (
          <li key={item} className="flex items-start gap-1.5 text-[11px] text-ink-600 leading-snug">
            <Check size={11} className="text-brand-600 shrink-0 mt-0.5" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        disabled={changing}
        onClick={() => onSelect(option)}
        className="w-full text-xs font-semibold px-3 py-2 rounded-lg transition-all disabled:opacity-60 mt-auto btn-primary justify-center"
      >
        {AUTH_BILLING.requestPlan}
      </button>

      {warnings?.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {warnings.map(w => (
            <li key={w} className="text-[10px] text-ink-400 leading-snug">• {w}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function BillingPlanPicker({ plans, changing, onSelectPlan }) {
  if (!plans?.length) return null

  const switchable = plans.filter(p => p.direction !== 'current')
  if (!switchable.length) return null

  const count = switchable.length

  return (
    <div>
      <h3 className="text-sm font-semibold text-ink-800 mb-1">{AUTH_BILLING.changePlan}</h3>
      <p className="text-xs text-ink-400 mb-3">{AUTH_BILLING.changePlanSubtitle}</p>

      <div
        className={[
          'flex gap-3 overflow-x-auto overscroll-x-contain snap-x snap-mandatory pb-1 -mx-0.5 px-0.5',
          'md:grid md:overflow-visible md:snap-none md:pb-0 md:mx-0 md:px-0',
          gridColsClass(count),
        ].join(' ')}
      >
        {switchable.map(option => (
          <div
            key={option.planId}
            className="snap-start shrink-0 w-[min(72vw,13.5rem)] md:w-auto md:shrink md:snap-align-none"
          >
            <PlanCard
              option={option}
              changing={changing}
              onSelect={onSelectPlan}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Confirm dialog for out-of-platform plan change or cancel requests. */
export function BillingRequestConfirmDialog({
  open,
  type,
  option,
  changing,
  onCancel,
  onConfirm,
}) {
  const [note, setNote] = useState('')
  if (!open) return null

  const isCancel = type === 'cancel'
  const title = isCancel ? AUTH_BILLING.confirmCancelTitle : AUTH_BILLING.confirmRequestTitle
  const body = isCancel ? AUTH_BILLING.confirmCancelBody : AUTH_BILLING.confirmRequestBody
  const confirmCopy = option?.planId ? planBillingPresentation(option.planId) : null

  return (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full">
        <h3 className="text-base font-bold text-ink-800 mb-2">{title}</h3>
        <p className="text-sm text-ink-500 mb-4">{body}</p>
        {!isCancel && confirmCopy && (
          <p className="text-sm font-semibold text-ink-700 mb-3">
            {confirmCopy.name} ({formatCatalogPriceLine(confirmCopy.price)})
          </p>
        )}
        {!isCancel && option?.warnings?.length > 0 && (
          <ul className="text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4 space-y-1">
            {option.warnings.map(w => (
              <li key={w}>• {w}</li>
            ))}
          </ul>
        )}
        <label className="block text-xs font-medium text-ink-500 mb-1.5">
          {AUTH_BILLING.requestNoteLabel}
        </label>
        <textarea
          value={note}
          onChange={e => setNote(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder={AUTH_BILLING.requestNotePlaceholder}
          className="input-base w-full text-sm mb-4 resize-y min-h-[4.5rem]"
        />
        <div className="flex gap-3">
          <button type="button" onClick={onCancel} disabled={changing} className="flex-1 btn-ghost border border-ink-200">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(note.trim() || null)}
            disabled={changing}
            className="flex-1 btn-primary text-sm font-semibold px-4 py-2 justify-center disabled:opacity-60"
          >
            {changing
              ? 'Sending…'
              : (isCancel ? AUTH_BILLING.requestCancelSubmit : AUTH_BILLING.requestSubmit)}
          </button>
        </div>
      </div>
    </div>
  )
}

export default BillingPlanPicker