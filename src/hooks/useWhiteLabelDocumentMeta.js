import { useEffect } from 'react'
import {
  formatWhiteLabelDocumentTitle,
  isWhiteLabelSurveyHost,
  PLATFORM_DOCUMENT_TITLE,
} from '@shared/whiteLabelMeta.js'

function setLinkHref(rel, href, type) {
  if (!href) return
  let link = document.head.querySelector(`link[data-wl-meta="1"][rel="${rel}"]`)
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('data-wl-meta', '1')
    link.rel = rel
    document.head.appendChild(link)
  }
  if (type) link.type = type
  link.href = href
}

function clearWhiteLabelIconLinks() {
  document.head
    .querySelectorAll('link[data-wl-meta="1"]')
    .forEach(node => node.remove())
}

/**
 * Keep document.title / favicon aligned with server-side white-label injection
 * after SPA hydration (custom survey hosts only).
 */
export function useWhiteLabelDocumentMeta({ enabled, surveyTitle, branding }) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined
    if (!isWhiteLabelSurveyHost(window.location.hostname)) return undefined

    const brandName = branding?.organizationName || null
    const title = formatWhiteLabelDocumentTitle({
      surveyTitle,
      brandName,
    })
    const previousTitle = document.title
    document.title = title

    const faviconHref = branding?.faviconHref || null
    if (faviconHref) {
      setLinkHref('icon', faviconHref, 'image/png')
      setLinkHref('apple-touch-icon', faviconHref)
    }

    return () => {
      document.title = previousTitle || PLATFORM_DOCUMENT_TITLE
      clearWhiteLabelIconLinks()
    }
  }, [
    enabled,
    surveyTitle,
    branding?.organizationName,
    branding?.faviconHref,
  ])
}
