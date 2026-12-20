import { useCallback } from 'react'
import { nav, navMarketingHome } from '@/utils/routing/appRoute'
import { isMarketingHomeRoute, scrollToMarketingTarget } from './scrollToSection'
import {
  isMarketingSiteHost,
  marketingLegalPathSegment,
  queueMarketingScroll,
} from '@shared/urls/siteHosts.js'

/** Header/footer nav from marketing home or legal pages (e.g. /privacy). */
export function useMarketingShellNav() {
  return useCallback((hash) => {
    if (hash === '#top') {
      scrollToMarketingTarget('#top')
      return
    }

    const routeView = hash.match(/^#\/([a-z-]+)/)?.[1]
    if (routeView) {
      nav(routeView)
      return
    }

    if (!isMarketingSiteHost()) {
      queueMarketingScroll(hash.replace(/^#/, ''))
      navMarketingHome()
      return
    }

    if (!isMarketingHomeRoute()) {
      const sectionId = hash.replace(/^#/, '')
      queueMarketingScroll(sectionId)
      if (marketingLegalPathSegment(window.location.pathname)) {
        window.location.assign(`${window.location.origin}/#/home`)
        return
      }
      navMarketingHome()
      return
    }

    scrollToMarketingTarget(hash)
  }, [])
}