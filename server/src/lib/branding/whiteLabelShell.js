/**
 * Build white-label HTML head metadata and inject into the SPA shell.
 */
import {
  escapeHtmlAttr,
  escapeHtmlText,
  formatWhiteLabelDocumentTitle,
  whiteLabelFaviconHref,
} from '../../../../shared/whiteLabelMeta.js'
import { canUseBrandKit } from '../../../../shared/billing/planFeatures.js'
import { readBrandKit, readBrandFavicon } from '../platform/orgSettings.js'
import { loadSpaShellHtml } from './spaShell.js'

const NEUTRAL_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow" />
    <title></title>
  </head>
  <body></body>
</html>
`

export function neutralWhiteLabelHtml() {
  return NEUTRAL_HTML
}

export function buildWhiteLabelMeta({
  organizationName,
  surveyTitle = null,
  settings,
  planId,
  faviconOverride = null,
} = {}) {
  const brandName = String(organizationName || '').trim() || 'Survey'
  const title = formatWhiteLabelDocumentTitle({ surveyTitle, brandName })
  const brandingAllowed = canUseBrandKit(planId)
  const theme = brandingAllowed ? readBrandKit(settings) : null
  const logoUrl = brandingAllowed ? (theme?.logoUrl || null) : null
  const favicon = faviconOverride || readBrandFavicon(settings)
  // Always expose a favicon URL for verified white-label hosts so crawlers
  // do not keep a previously cached platform icon.
  const faviconHref = whiteLabelFaviconHref(favicon?.updatedAt)
  const description = surveyTitle
    ? `${surveyTitle} — ${brandName}`
    : brandName

  return {
    title,
    description,
    siteName: brandName,
    ogImage: logoUrl,
    faviconHref,
    brandName,
  }
}

/** Inject tenant meta into SPA HTML; strips hardcoded Rescope title/icons. */
export function injectWhiteLabelHead(html, meta) {
  const title = escapeHtmlText(meta.title)
  const description = escapeHtmlAttr(meta.description)
  const siteName = escapeHtmlAttr(meta.siteName)
  const ogTitle = escapeHtmlAttr(meta.title)
  const ogImage = meta.ogImage ? escapeHtmlAttr(meta.ogImage) : ''
  const faviconHref = meta.faviconHref ? escapeHtmlAttr(meta.faviconHref) : ''

  let out = String(html)
  out = out.replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`)
  out = out.replace(/<link\b[^>]*\brel=["'](?:shortcut )?icon["'][^>]*>/gi, '')
  out = out.replace(/<link\b[^>]*\brel=["']apple-touch-icon["'][^>]*>/gi, '')
  out = out.replace(/<meta\b[^>]*\bname=["']description["'][^>]*>/gi, '')
  out = out.replace(/<meta\b[^>]*\bproperty=["']og:(?:title|site_name|image)["'][^>]*>/gi, '')

  const tags = [
    `<meta name="description" content="${description}" />`,
    `<meta property="og:title" content="${ogTitle}" />`,
    `<meta property="og:site_name" content="${siteName}" />`,
  ]
  if (ogImage) {
    tags.push(`<meta property="og:image" content="${ogImage}" />`)
  }
  if (faviconHref) {
    tags.push(`<link rel="icon" type="image/png" sizes="96x96" href="${faviconHref}" />`)
    tags.push(`<link rel="apple-touch-icon" sizes="96x96" href="${faviconHref}" />`)
  }

  return out.replace(/<\/head>/i, `    ${tags.join('\n    ')}\n  </head>`)
}

export async function renderWhiteLabelShellHtml(meta) {
  const shell = await loadSpaShellHtml()
  return injectWhiteLabelHead(shell, meta)
}

/** First path segment that can be a public survey slug (not assets/embed). */
export function publicPathFromRequestUri(requestUri) {
  const raw = String(requestUri || '').split('?')[0]
  const segments = raw.split('/').filter(Boolean)
  if (!segments.length) return null
  if (segments[0] === 'embed') {
    const slug = segments[1]
    if (!slug || slug.includes('.')) return null
    return slug
  }
  if (segments[0] === 'assets' || segments[0].includes('.')) return null
  return segments[0]
}
