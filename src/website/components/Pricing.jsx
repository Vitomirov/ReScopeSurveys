import {
  MARKETING_PLAN_MATRIX,
  MARKETING_PRICING_SECTION,
  listMarketingPricingPlans,
} from '@shared/billing/planCatalog.js'
import { navMarketingHome } from '@/utils/routing/appRoute'
import { isMarketingSiteHost, queueMarketingScroll } from '@shared/urls/siteHosts.js'
import { scrollToMarketingTarget } from '@/website/scrollToSection'
import { Button } from './Button'
import { SectionHead } from './SectionHead'

/** Plan comparison table anchor (signup “Compare all plans”). */
export const pricingCompareHash = `#${MARKETING_PRICING_SECTION.compareSectionId}`

/** @deprecated use pricingCompareHash — kept for callers expecting the export name */
export const pricingSectionHash = pricingCompareHash

function isOnMarketingPageRoute() {
  const routeHash = window.location.hash.replace(/\?.*/, '')
  return routeHash === '#/home' || routeHash === '#/' || routeHash === ''
}

export function goToPricingSection() {
  const { compareSectionId } = MARKETING_PRICING_SECTION

  if (!isMarketingSiteHost()) {
    queueMarketingScroll(compareSectionId)
    navMarketingHome()
    return
  }
  if (!isOnMarketingPageRoute()) {
    queueMarketingScroll(compareSectionId)
    navMarketingHome()
    return
  }
  scrollToMarketingTarget(pricingCompareHash)
}

export function PricingCompareLink({ className = '' }) {
  return (
    <button
      type="button"
      onClick={goToPricingSection}
      className={`text-sm font-semibold text-brand-600 underline-offset-4 hover:text-brand-700 hover:underline ${className}`.trim()}
    >
      Compare all plans
    </button>
  )
}

function planColumnLabel(plan) {
  if (plan.price.type === 'label') {
    return { name: plan.name, priceHint: plan.price.label }
  }
  return { name: plan.name, priceHint: plan.price.amount }
}

function MatrixCell({ value }) {
  const absent = value === '—'
  return (
    <td className={absent ? 'plan-matrix__cell plan-matrix__cell--na' : 'plan-matrix__cell'}>
      {value}
    </td>
  )
}

export function Pricing({ isAuthenticated }) {
  const plans = listMarketingPricingPlans()

  return (
    <section id={MARKETING_PRICING_SECTION.id}>
      <div className="wrap">
        <SectionHead
          align="center"
          eyebrow={MARKETING_PRICING_SECTION.eyebrow}
          title={MARKETING_PRICING_SECTION.title}
          subtitle={MARKETING_PRICING_SECTION.subtitle}
        />
        <div className="pricing-grid">
          {plans.map(plan => (
            <article key={plan.id} className={`plan-card${plan.featured ? ' plan-card--featured' : ''}`}>
              <div className="pname">{plan.name}</div>
              <div className="pdesc">{plan.description}</div>
              {plan.price.type === 'label' ? (
                <div className="price-label">{plan.price.label}</div>
              ) : (
                <div className="price">
                  {plan.price.amount}
                  <span>{plan.price.suffix}</span>
                </div>
              )}
              {plan.pricingNote ? (
                <p className="plan-card__note">{plan.pricingNote}</p>
              ) : null}
              <hr className="plan-card__rule" aria-hidden />
              <ul className="plan-card__features">
                {plan.highlights.map(item => (
                  <li key={item}>
                    <span className="mark">✓</span>
                    {item}
                  </li>
                ))}
              </ul>
              <Button
                ctaId={plan.cta.ctaId}
                planId={plan.cta.planId}
                label={plan.cta.label}
                variant={plan.cta.variant}
                isAuthenticated={isAuthenticated}
              />
            </article>
          ))}
        </div>
        <PlanComparisonMatrix plans={plans} />
      </div>
    </section>
  )
}

function PlanComparisonMatrix({ plans }) {
  const { title, rows } = MARKETING_PLAN_MATRIX
  const columns = plans.map(planColumnLabel)

  return (
    <div
      id={MARKETING_PRICING_SECTION.compareSectionId}
      className="plan-matrix"
      aria-labelledby="plan-matrix-caption"
    >
      <h3 id="plan-matrix-caption" className="plan-matrix__title">
        {title}
      </h3>
      <div className="plan-matrix__scroll">
        <table className="plan-matrix__table">
          <thead>
            <tr>
              <th scope="col">Feature / capability</th>
              {columns.map(col => (
                <th key={col.name} scope="col">
                  <span className="plan-matrix__col-name">{col.name}</span>
                  <span className="plan-matrix__col-price">{col.priceHint}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.feature}>
                <th scope="row">{row.feature}</th>
                {row.values.map((value, i) => (
                  <MatrixCell key={`${row.feature}-${columns[i].name}`} value={value} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}