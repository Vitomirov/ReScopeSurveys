import { signupIntentSummary } from '@shared/billing/planCatalog.js'
import { CatalogPlanPrice } from '@/components/shared/billing/CatalogPlanPrice.jsx'
import { AuthBrandAside, AuthBrandCompact, AuthHighlightList } from './AuthBrandAside.jsx'

/** Desktop left rail — plan summary for signup. */
export function SignupPlanPanelAside({ planId }) {
  const summary = signupIntentSummary(planId)

  return (
    <AuthBrandAside
      ariaLabel="Plan summary"
      eyebrow="Your selected plan"
      title={summary.name}
      detail={summary.detail}
      highlights={summary.highlights}
      footerNote="7-day free trial · No credit card required · Cancel or change plans anytime"
    >
      <div className="mt-4">
        <CatalogPlanPrice price={summary.price} variant="signupLg" />
      </div>
    </AuthBrandAside>
  )
}

/** Mobile — compact plan strip above the form. */
export function SignupPlanPanelCompact({ planId }) {
  const summary = signupIntentSummary(planId)

  return (
    <AuthBrandCompact
      ariaLabel="Plan summary"
      eyebrow="Selected plan"
      title={summary.name}
      detail={summary.detail}
      highlights={summary.highlights.slice(0, 3)}
    >
      <div className="mt-3 flex justify-end">
        <CatalogPlanPrice price={summary.price} variant="signupMd" />
      </div>
    </AuthBrandCompact>
  )
}
