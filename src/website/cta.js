import { nav, navMarketingHome } from '@/utils/routing/appRoute'
import { normalizeSignupPlanId } from '@shared/billing/planCatalog.js'
import { isMarketingSiteHost, queueMarketingScroll } from '@shared/urls/siteHosts.js'
import { MARKETING_CONTACT } from './content/marketingContent'
import { scrollToMarketingTarget } from './scrollToSection'

/** @typedef {'freeTrial' | 'signIn' | 'contact' | 'dashboard' | 'bookDemo' | 'salesEmail'} MarketingCtaId */

/** @typedef {{ type: 'route', view: 'signup' | 'login' | 'home' | 'dashboard', plan?: string } | { type: 'hash', hash: string } | { type: 'mailto', href: string }} CtaAction */

/** @type {Record<MarketingCtaId, CtaAction>} */
export const CTA_ACTIONS = {
  freeTrial: { type: 'route', view: 'signup', plan: 'free_trial' },
  signIn: { type: 'route', view: 'login' },
  contact: { type: 'hash', hash: '#contact' },
  dashboard: { type: 'route', view: 'dashboard' },
  bookDemo: { type: 'mailto', href: MARKETING_CONTACT.bookDemoMailto },
  salesEmail: { type: 'mailto', href: `mailto:${MARKETING_CONTACT.salesEmail}` },
}

export function navToSignup(planId) {
  nav('signup', null, { plan: normalizeSignupPlanId(planId) })
}

export function runCtaAction(action, { isAuthenticated } = {}) {
  if (!action) return
  if (action.type === 'route') {
    if (action.view === 'dashboard' && isAuthenticated) {
      nav('dashboard')
      return
    }
    if (action.view === 'dashboard' && !isAuthenticated) {
      navToSignup('free_trial')
      return
    }
    if (action.view === 'signup') {
      navToSignup(action.plan ?? 'free_trial')
      return
    }
    nav(action.view)
    return
  }
  if (action.type === 'hash') {
    if (!isMarketingSiteHost()) {
      queueMarketingScroll(action.hash.replace(/^#/, ''))
      navMarketingHome()
      return
    }
    const routeHash = window.location.hash.replace(/\?.*/, '')
    const onMarketing = routeHash === '#/home' || routeHash === '#/' || routeHash === ''
    if (!onMarketing) {
      navMarketingHome()
      requestAnimationFrame(() => scrollToMarketingTarget(action.hash))
      return
    }
    scrollToMarketingTarget(action.hash)
    return
  }
  if (action.type === 'mailto') {
    window.location.href = action.href
  }
}

export function resolveCta(ctaId) {
  return CTA_ACTIONS[ctaId] ?? null
}
