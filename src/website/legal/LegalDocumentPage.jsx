import { useEffect } from 'react'
import { MarketingMarkdown } from './marketingMarkdown'
import { Footer } from '../sections/Footer'
import { Header } from '../sections/Header'
import { useMarketingShellNav } from '../useMarketingShellNav'
import '../styles/marketing.css'

export function LegalDocumentPage({
  isAuthenticated = false,
  pageTitle,
  pageDescription,
  canonicalUrl,
  markdown,
  ariaLabel,
}) {
  const onNavHash = useMarketingShellNav()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  useEffect(() => {
    const prevTitle = document.title
    document.title = pageTitle

    let meta = document.querySelector('meta[name="description"]')
    const createdMeta = !meta
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'description')
      document.head.appendChild(meta)
    }
    const prevDescription = meta.getAttribute('content')
    meta.setAttribute('content', pageDescription)

    let canonical = document.querySelector('link[rel="canonical"]')
    const createdCanonical = !canonical
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.setAttribute('rel', 'canonical')
      document.head.appendChild(canonical)
    }
    const prevCanonical = canonical.getAttribute('href')
    canonical.setAttribute('href', canonicalUrl)

    return () => {
      document.title = prevTitle
      if (createdMeta) meta.remove()
      else if (prevDescription) meta.setAttribute('content', prevDescription)
      else meta.removeAttribute('content')

      if (createdCanonical) canonical.remove()
      else if (prevCanonical) canonical.setAttribute('href', prevCanonical)
      else canonical.removeAttribute('href')
    }
  }, [pageTitle, pageDescription, canonicalUrl])

  return (
    <div className="mkt-site">
      <Header isAuthenticated={isAuthenticated} onNavHash={onNavHash} />
      <main className="mkt-main mkt-main--legal">
        <article className="mkt-legal wrap" aria-label={ariaLabel}>
          <MarketingMarkdown source={markdown} />
        </article>
      </main>
      <Footer onNavHash={onNavHash} />
    </div>
  )
}