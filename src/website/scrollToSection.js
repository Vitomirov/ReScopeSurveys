import { MARKETING_LEGAL_PATHS, marketingLegalPathSegment } from '@shared/urls/siteHosts.js'

const DEFAULT_OFFSET = 76

/** True when the SPA hash is the public marketing home route. */
export function isMarketingHomeRoute() {
  if (typeof window === 'undefined') return true
  if (marketingLegalPathSegment(window.location.pathname)) return false
  const routeHash = window.location.hash.replace(/\?.*/, '')
  const hashView = routeHash.match(/^#\/([^/?]+)$/)?.[1]
  if (hashView && MARKETING_LEGAL_PATHS.includes(hashView)) return false
  return routeHash === '#/home' || routeHash === '#/' || routeHash === ''
}

/** Sticky header clearance + small breathing room for in-page nav. */
export function getMarketingScrollOffset() {
  const header = document.querySelector('.mkt-site header')
  if (!header) return DEFAULT_OFFSET
  return Math.ceil(header.getBoundingClientRect().height) + 12
}

export function scrollToMarketingTarget(hash, { behavior = 'smooth' } = {}) {
  if (hash === '#top' || !hash) {
    window.scrollTo({ top: 0, behavior })
    return
  }

  const id = hash.startsWith('#') ? hash.slice(1) : hash
  const el = document.getElementById(id)
  if (!el) return

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const scrollBehavior = reduceMotion ? 'auto' : behavior
  const offset = getMarketingScrollOffset()
  const top = el.getBoundingClientRect().top + window.scrollY - offset

  window.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior })
}
