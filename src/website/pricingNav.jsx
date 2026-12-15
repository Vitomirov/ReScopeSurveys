import { MARKETING_PRICING_SECTION } from '@shared/billing/planCatalog.js'
import { navMarketingHome } from '@/utils/routing/appRoute'
import { isMarketingSiteHost, queueMarketingScroll } from '@shared/urls/siteHosts.js'
import { isMarketingHomeRoute, scrollToMarketingTarget } from '@/website/scrollToSection'

/** Plan comparison table anchor (signup “Compare all plans”). */
export const pricingCompareHash = `#${MARKETING_PRICING_SECTION.compareSectionId}`

export function goToPricingSection() {
  const { compareSectionId } = MARKETING_PRICING_SECTION

  if (!isMarketingSiteHost()) {
    queueMarketingScroll(compareSectionId)
    navMarketingHome()
    return
  }
  if (!isMarketingHomeRoute()) {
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