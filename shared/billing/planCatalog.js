// ─── Public plan catalog (shared by client + server) ───────────────────────

import { maxSurveys } from './planFeatures.js'

/** Ordered tiers — higher number = higher plan. */
export const PLAN_CATALOG = {
  free_trial: {
    id: 'free_trial',
    name: 'Free Trial',
    seats: 1,
    priceCents: 0,
    tier: 0,
    selfService: false,
    highlights: [
      '5 surveys',
      '1 seat',
      '7-day trial',
      'Core survey builder',
    ],
    marketingDescription: 'Try the full builder free for 14 days.',
    showOnPricingPage: false,
    marketingFeatured: false,
    marketingCta: 'signup',
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    seats: 3,
    priceCents: 14900,
    tier: 1,
    selfService: false,
    highlights: [
      'Up to 3 users · unlimited surveys & responses',
      '9 core question types (select, text, date, phone, NPS, ratings)',
      'Live editing, workflow statuses & metadata tags (CODE, Client, Topic)',
      'Standard CSV export · Admin/Editor roles · optional 2FA',
      'Email support · zero-access privacy posture',
    ],
    marketingDescription:
      'Solo recruiters and micro-teams running straightforward screeners without complex routing.',
    showOnPricingPage: true,
    marketingFeatured: false,
    marketingCta: 'signup',
    pricingNote:
      '€1,490/yr when paid annually (2 months free). 7-day evaluation via support@rescopesurveys.com.',
  },
  professional: {
    id: 'professional',
    name: 'Pro',
    seats: 5,
    priceCents: 39900,
    tier: 2,
    selfService: false,
    highlights: [
      'Everything in Starter · up to 15 users',
      'All 20 question types (matrix, MaxDiff, card sort, cascades, sliders, and more)',
      'Skip/branch logic, screen-outs, piping & in-builder branch test runner',
      '"Since last export" incremental CSV & automated per-survey DNC scrubbing',
      'Device fingerprinting (up to 1,000 calls/day) · duplicate email prevention',
    ],
    marketingDescription:
      'Small fieldwork teams building full recruitment screeners manually.',
    showOnPricingPage: true,
    marketingFeatured: true,
    marketingCta: 'signup',
    pricingNote:
      '€3,990/yr when paid annually (2 months free). 7-day evaluation via support@rescopesurveys.com.',
  },
  enterprise: {
    id: 'enterprise',
    name: 'Agency',
    seats: 10,
    priceCents: 80000,
    tier: 3,
    selfService: false,
    highlights: [
      'Everything in Pro · unlimited users (expandable on quote)',
      'Structured Excel/CSV import & BYOK Claude MCP / HTTP Import API',
      'Agency logo, theme colors & custom survey domain (surveys.youragency.com)',
      'Panel Management module included up to 15,000 panelists',
      'Unlimited fingerprinting option · optional self-hosted Docker · founder support',
    ],
    marketingDescription:
      'Agencies that want automation, custom domains, or panel access — scoped to your volume.',
    showOnPricingPage: true,
    marketingFeatured: false,
    marketingCta: 'signup',
    pricingNote:
      '€8,000/yr when paid annually (2 months free). Custom quotes available for smaller teams. 7-day evaluation via support@rescopesurveys.com.',
  },
}

/** Marketing page — pricing section intro (non-plan copy). */
export const MARKETING_PRICING_SECTION = {
  id: 'pricing',
  /** In-page anchor for the tier comparison table (“Compare all plans”). */
  compareSectionId: 'pricing-compare',
  eyebrow: 'Pricing',
  title: 'Flat per-agency pricing — no per-seat tax.',
  subtitle:
    'Starter covers core screeners, Pro unlocks full fieldwork scripting and deduplicated exports, and Agency adds import automation, custom domains, and panel access. Every tier includes a 7-day evaluation; annual prepay saves 2 months.',
}

/** Side-by-side feature matrix (columns match `listMarketingPricingPlans()` order). */
export const MARKETING_PLAN_MATRIX = {
  title: 'Compare capabilities',
  rows: [
    { feature: 'User accounts included', values: ['Up to 3', 'Up to 15', 'Unlimited'] },
    { feature: 'Surveys & responses', values: ['Unlimited', 'Unlimited', 'Unlimited'] },
    { feature: 'Question types', values: ['9 core types', 'All 20 types', 'All 20 types'] },
    {
      feature: 'Live survey edits & metadata tags',
      values: ['Included', 'Included', 'Included'],
    },
    {
      feature: 'Skip/branch routing, screen-outs & piping',
      values: ['—', 'Included', 'Included'],
    },
    {
      feature: 'Unique email & device fingerprinting',
      values: ['—', 'Up to 1,000/day', 'Up to 1,000/day (unlimited opt.)'],
    },
    {
      feature: '"Since last export" & Exclusion list CSV scrubbing',
      values: ['—', 'Included', 'Included'],
    },

    { feature: 'Structured Excel / CSV survey import', values: ['—', '—', 'Included'] },
    { feature: 'Direct AI connector (BYOK Claude MCP & API)', values: ['—', '—', 'Included'] },
    {
      feature: 'Brand colors, logo & custom survey domain',
      values: ['—', '—', 'Included'],
    },
    {
      feature: 'Connected Panel Management module',
      values: ['—', '—', 'Up to 15k panelists'],
    },
    {
      feature: 'Automated email export',
      values: ['—', '—', 'Custom quote'],
    },
    { feature: 'Self-hosted single-tenant VPS instance', values: ['—', '—', 'Custom quote'] },
  ],
}

export const PLAN_CATALOG_IDS = Object.keys(PLAN_CATALOG)

/** Plans rendered on the public pricing grid, in display order. */
export const MARKETING_PRICING_PLAN_IDS = PLAN_CATALOG_IDS.filter(
  id => PLAN_CATALOG[id].showOnPricingPage,
)

export function catalogPlan(planId) {
  return PLAN_CATALOG[planId] ?? null
}

/** Public tier labels — Starter, Pro, Agency (ids remain starter / professional / enterprise). */
export function planDisplayName(planId) {
  const plan = catalogPlan(planId)
  if (plan?.name) return plan.name
  return String(planId || '').replace(/_/g, ' ')
}

export function proAndAgencyPlanLabel() {
  return `${planDisplayName('professional')} and ${planDisplayName('enterprise')}`
}

export function normalizeSignupPlanId(planId) {
  const id = String(planId || '').trim()
  if (id && catalogPlan(id)) return id
  return 'free_trial'
}

export function planTier(planId) {
  return catalogPlan(planId)?.tier ?? -1
}

export function comparePlanTiers(fromPlanId, toPlanId) {
  return planTier(toPlanId) - planTier(fromPlanId)
}

export function isPlanUpgrade(fromPlanId, toPlanId) {
  return comparePlanTiers(fromPlanId, toPlanId) > 0
}

export function isPlanDowngrade(fromPlanId, toPlanId) {
  return comparePlanTiers(fromPlanId, toPlanId) < 0
}

/** @returns {{ type: 'label', label: string } | { type: 'price', amount: string, suffix: string }} */
export function planPriceDisplay(planId) {
  const plan = catalogPlan(planId)
  if (!plan) return { type: 'price', amount: '—', suffix: '' }
  if (plan.marketingPriceLabel) {
    return { type: 'label', label: plan.marketingPriceLabel }
  }
  if (plan.priceCents === 0) {
    return { type: 'price', amount: 'Free', suffix: '' }
  }
  const euros = Math.round(plan.priceCents / 100)
  const formatted = euros >= 1000 ? euros.toLocaleString('en-IE') : String(euros)
  return { type: 'price', amount: `€${formatted}`, suffix: '/month' }
}

export function marketingPlanCard(planId) {
  const plan = catalogPlan(planId)
  if (!plan?.showOnPricingPage) return null
  const price = planPriceDisplay(planId)
  const isContact = plan.marketingCta === 'contact'
  return {
    id: plan.id,
    name: plan.name,
    description: plan.marketingDescription,
    featured: Boolean(plan.marketingFeatured),
    highlights: plan.highlights,
    pricingNote: plan.pricingNote ?? '',
    price,
    cta: {
      label: isContact ? (plan.marketingCtaLabel ?? 'Contact us') : `Choose ${plan.name}`,
      variant: isContact ? 'ghost' : (plan.marketingFeatured ? 'primary' : 'ghost'),
      planId: isContact ? undefined : plan.id,
      ctaId: isContact ? (plan.marketingContactCta ?? 'contact') : undefined,
    },
  }
}

export function listMarketingPricingPlans() {
  return MARKETING_PRICING_PLAN_IDS.map(marketingPlanCard).filter(Boolean)
}

/** Dashboard billing — same marketing copy as the public pricing grid. */
export function planBillingPresentation(planId) {
  const plan = catalogPlan(planId)
  if (!plan) return null
  return {
    planId: plan.id,
    name: planDisplayName(planId),
    description: plan.marketingDescription ?? '',
    highlights: plan.highlights ?? [],
    pricingNote: plan.pricingNote ?? '',
    price: planPriceDisplay(planId),
    seats: plan.seats,
    maxSurveys: maxSurveys(planId),
  }
}

/** Short copy for signup screen from chosen plan intent. */
export function signupIntentSummary(planId) {
  const intent = normalizeSignupPlanId(planId)
  const plan = catalogPlan(intent)
  if (!plan || intent === 'free_trial') {
    return {
      planId: 'free_trial',
      name: PLAN_CATALOG.free_trial.name,
      headline: 'Start your 14-day free trial',
      detail: 'No credit card required. Upgrade or change plans anytime by talking to us.',
      highlights: PLAN_CATALOG.free_trial.highlights,
      price: planPriceDisplay('free_trial'),
    }
  }
  const price = planPriceDisplay(intent)
  const priceLine = price.type === 'label'
    ? price.label
    : `${price.amount}${price.suffix ? ` ${price.suffix}` : ''}`
  return {
    planId: intent,
    name: plan.name,
    headline: `Create your organization — ${plan.name}`,
    detail: `You'll begin on a free trial. We will confirm ${priceLine} before any billing starts.`,
    highlights: plan.highlights,
    price,
  }
}

export function selfServiceTargetPlanIds(currentPlanId) {
  const paidSelfService = PLAN_CATALOG_IDS.filter(
    id => id !== currentPlanId && PLAN_CATALOG[id].selfService,
  )
  return paidSelfService
}

export function serializeCatalogPlan(planId) {
  const plan = catalogPlan(planId)
  if (!plan) return null
  const surveyCap = maxSurveys(planId)
  return {
    id: plan.id,
    name: plan.name,
    seats: plan.seats,
    priceCents: plan.priceCents,
    maxSurveys: surveyCap,
    highlights: plan.highlights,
    tier: plan.tier,
    selfService: plan.selfService,
  }
}
