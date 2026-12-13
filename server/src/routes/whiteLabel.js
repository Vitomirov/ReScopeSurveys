/**
 * White-label document shell + favicon for enterprise custom domains.
 * nginx proxies non-platform Host requests here (see docker/nginx.conf).
 */
import { isWhiteLabelSurveyHost } from '../../../shared/whiteLabelMeta.js'
import { clientDomainFromRequest, findPublicSurvey } from '../lib/survey/public/surveyPublicPath.js'
import { findVerifiedOrgBySurveyDomain } from '../lib/branding/findOrgBySurveyDomain.js'
import {
  brandFaviconToPngBuffer,
  generateMonogramFavicon,
  generateSquareFavicon,
} from '../lib/branding/faviconGenerate.js'
import {
  buildWhiteLabelMeta,
  injectWhiteLabelHead,
  neutralWhiteLabelHtml,
  publicPathFromRequestUri,
  renderWhiteLabelShellHtml,
} from '../lib/branding/whiteLabelShell.js'
import {
  patchOrgSettings,
  readBrandFavicon,
  readBrandKit,
} from '../lib/platform/orgSettings.js'
import { canUseBrandKit } from '../../../shared/billing/planFeatures.js'
import { loadSpaShellHtml } from '../lib/branding/spaShell.js'

const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const EMPTY_MANIFEST = {
  name: '',
  short_name: '',
  icons: [],
  display: 'standalone',
  start_url: '/',
}

function requestHostname(request) {
  return String(request.hostname || request.headers.host || '')
    .split(':')[0]
    .toLowerCase()
}

function originalRequestUri(request) {
  return String(
    request.headers['x-original-uri']
    || request.headers['x-forwarded-uri']
    || request.raw?.url
    || '/',
  )
}

async function resolveWhiteLabelOrg(app, request) {
  const hostname = requestHostname(request)
  if (!isWhiteLabelSurveyHost(hostname)) return null
  const clientDomain = clientDomainFromRequest(request)
  if (!clientDomain) return null

  const cacheKey = `wl-org:${clientDomain}`
  const cached = app.cache.loadOnce
    ? await app.cache.loadOnce(cacheKey, async () => {
      return findVerifiedOrgBySurveyDomain(app.prisma, clientDomain)
    })
    : await findVerifiedOrgBySurveyDomain(app.prisma, clientDomain)
  return cached
}

async function ensureOrgFavicon(app, org) {
  const existing = readBrandFavicon(org.settings)
  if (existing?.pngDataUrl) return existing

  let generated = null
  if (canUseBrandKit(org.planId)) {
    const theme = readBrandKit(org.settings)
    if (theme?.logoUrl) {
      generated = await generateSquareFavicon(theme.logoUrl)
    }
  }
  if (!generated) {
    generated = await generateMonogramFavicon(org.name)
  }
  if (!generated) return null

  const settings = patchOrgSettings(org.settings, { brandFavicon: generated })
  await app.prisma.organization.update({
    where: { id: org.id },
    data: { settings },
  })
  app.cache.invalidateOrg(org.id)
  org.settings = settings
  return generated
}

/** Fallback title from slug when the survey row is missing (closed/removed URLs still in Google). */
function titleFromPublicPath(publicPath) {
  const base = String(publicPath || '').replace(/-\d{6}$/, '')
  const words = base.split('-').filter(Boolean)
  if (!words.length) return null
  return words.map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

async function surveyTitleForUri(app, org, requestUri, clientDomain) {
  const publicPath = publicPathFromRequestUri(requestUri)
  if (!publicPath) return null
  try {
    const row = await findPublicSurvey(app.prisma, publicPath, clientDomain)
    if (row && row.organizationId === org.id) {
      const title = row.survey?.title
      if (typeof title === 'string' && title.trim()) return title.trim()
    }
  } catch {
    // fall through to slug title
  }
  return titleFromPublicPath(publicPath)
}

export async function registerWhiteLabelRoutes(app) {
  app.get('/api/public/wl/document', async (request, reply) => {
    const hostname = requestHostname(request)
    if (!isWhiteLabelSurveyHost(hostname)) {
      try {
        const html = await loadSpaShellHtml()
        return reply.type('text/html; charset=utf-8').send(html)
      } catch (err) {
        request.log.error(err)
        return reply.code(503).type('text/html; charset=utf-8').send(neutralWhiteLabelHtml())
      }
    }

    const org = await resolveWhiteLabelOrg(app, request)
    if (!org) {
      return reply
        .code(404)
        .header('Cache-Control', 'private, no-store')
        .type('text/html; charset=utf-8')
        .send(neutralWhiteLabelHtml())
    }

    const favicon = await ensureOrgFavicon(app, org)
    const clientDomain = clientDomainFromRequest(request)
    const requestUri = originalRequestUri(request)
    const surveyTitle = await surveyTitleForUri(app, org, requestUri, clientDomain)

    const meta = buildWhiteLabelMeta({
      organizationName: org.name,
      surveyTitle,
      settings: org.settings,
      planId: org.planId,
      faviconOverride: favicon,
    })

    try {
      const html = await renderWhiteLabelShellHtml(meta)
      return reply
        .header('Cache-Control', 'private, no-cache')
        .type('text/html; charset=utf-8')
        .send(html)
    } catch (err) {
      request.log.error(err)
      // Fallback: still avoid Rescope branding in the head.
      const fallback = injectWhiteLabelHead(neutralWhiteLabelHtml(), meta)
      return reply
        .code(503)
        .header('Cache-Control', 'private, no-store')
        .type('text/html; charset=utf-8')
        .send(fallback)
    }
  })

  async function sendWhiteLabelFavicon(request, reply) {
    const hostname = requestHostname(request)
    if (!isWhiteLabelSurveyHost(hostname)) {
      return reply.code(404).send({ error: 'Not found' })
    }

    const org = await resolveWhiteLabelOrg(app, request)
    if (!org) {
      return reply
        .code(404)
        .header('Cache-Control', 'private, no-store')
        .type('image/png')
        .send(TRANSPARENT_PNG)
    }

    let favicon = await ensureOrgFavicon(app, org)
    let png = brandFaviconToPngBuffer(favicon)
    if (!png) {
      // Last resort for verified tenants — never serve empty/transparent
      // (Google keeps the previously cached platform favicon).
      favicon = await generateMonogramFavicon(org.name)
      png = brandFaviconToPngBuffer(favicon)
    }
    if (!png) {
      return reply
        .header('Cache-Control', 'private, no-cache')
        .type('image/png')
        .send(TRANSPARENT_PNG)
    }

    const version = favicon.updatedAt ? new Date(favicon.updatedAt).getTime() : Date.now()
    return reply
      .header('Cache-Control', 'public, max-age=86400')
      .header('ETag', `"wl-fav-${org.id}-${version}"`)
      .type('image/png')
      .send(png)
  }

  app.get('/api/public/wl/favicon', sendWhiteLabelFavicon)
  app.get('/api/public/wl/favicon.ico', sendWhiteLabelFavicon)

  app.get('/api/public/wl/manifest.json', async (request, reply) => {
    const hostname = requestHostname(request)
    if (!isWhiteLabelSurveyHost(hostname)) {
      return reply.code(404).send({ error: 'Not found' })
    }

    const org = await resolveWhiteLabelOrg(app, request)
    if (!org) {
      return reply
        .code(404)
        .header('Cache-Control', 'private, no-store')
        .send(EMPTY_MANIFEST)
    }

    const favicon = await ensureOrgFavicon(app, org)
    const faviconHref = favicon?.pngDataUrl
      ? `/favicon.ico?v=${new Date(favicon.updatedAt || Date.now()).getTime()}`
      : null
    const name = String(org.name || '').trim() || 'Survey'

    return reply
      .header('Cache-Control', 'private, no-cache')
      .send({
        name,
        short_name: name.slice(0, 12),
        icons: faviconHref
          ? [{ src: faviconHref, sizes: '96x96', type: 'image/png' }]
          : [],
        display: 'standalone',
        start_url: '/',
      })
  })
}
