import { useCallback, useEffect } from 'react'
import { MARKETING_META } from './content/marketingContent'
import { Compare } from './sections/Compare'
import { Features } from './sections/Features'
import { FinalCta } from './sections/FinalCta'
import { TrustPrivacy } from './sections/TrustPrivacy'
import { Footer } from './sections/Footer'
import { Header } from './sections/Header'
import { Hero } from './sections/Hero'
import { Pricing } from './sections/Pricing'
import { Steps } from './sections/Steps'
import { scrollToMarketingTarget } from './scrollToSection'
import { MKT_SCROLL_STORAGE_KEY } from '@shared/urls/siteHosts.js'
import './styles/marketing.css'

const BUILDER_TITLE = 'Rescope Surveys — Builder'

export function MarketingPage({ isAuthenticated = false }) {
  useEffect(() => {
    const prev = document.title
    document.title = MARKETING_META.title

    let meta = document.querySelector('meta[name="description"]')
    const created = !meta
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'description')
      document.head.appendChild(meta)
    }
    const prevDescription = meta.getAttribute('content')
    meta.setAttribute('content', MARKETING_META.description)

    return () => {
      document.title = prev || BUILDER_TITLE
      if (created) {
        meta.remove()
        return
      }
      if (prevDescription) meta.setAttribute('content', prevDescription)
      else meta.removeAttribute('content')
    }
  }, [])

  useEffect(() => {
    try {
      const target = sessionStorage.getItem(MKT_SCROLL_STORAGE_KEY)
      if (!target) return
      sessionStorage.removeItem(MKT_SCROLL_STORAGE_KEY)
      requestAnimationFrame(() => scrollToMarketingTarget(`#${target.replace(/^#/, '')}`))
    } catch {
      /* ignore */
    }
  }, [])

  const onNavHash = useCallback((hash) => {
    scrollToMarketingTarget(hash)
  }, [])

  return (
    <div className="mkt-site">
      <Header isAuthenticated={isAuthenticated} onNavHash={onNavHash} />
      <main className="mkt-main">
        <Hero isAuthenticated={isAuthenticated} onNavHash={onNavHash} />
        <div className="mkt-sheet-edge" aria-hidden="true" />
        <Compare />
        <Features />
        <Steps />
        <Pricing isAuthenticated={isAuthenticated} />
        <TrustPrivacy />
        <FinalCta isAuthenticated={isAuthenticated} />
      </main>
      <Footer onNavHash={onNavHash} />
    </div>
  )
}

export default MarketingPage
