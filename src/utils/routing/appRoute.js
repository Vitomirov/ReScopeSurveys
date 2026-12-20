// ─── Hash routing ──────────────────────────────────────────────────────────
// The URL is the single source of truth for navigation, so every view
// survives a refresh and browser back/forward works.
//   #/                dashboard (signed in) or marketing home (signed out, marketing host)
//   #/home            marketing site (marketing host)
//   #/privacy         privacy policy (marketing host or unified dev)
//   #/terms           terms of service (marketing host or unified dev)
//   #/login           sign in (app host in production)
//   #/signup?plan=starter   create org (app host in production)
//   #/forgot-password             request a reset link
//   #/reset-password?token=…      choose a new password (emailed link)
//   #/accept-invite?token=…       join an organization (emailed link)
//   #/verify-email?token=…        confirm email address (emailed link)
//   #/builder/:id     edit (unknown id = new draft)
//   #/builder/:id?export=1  edit and open Export Manager (notification deep link)
//   #/export-download?surveyId=&exportId=  authenticated CSV download from email
//   #/preview/:id     preview
//   #/take/:id        public taker — no auth
//   #/embed/:id       embedded taker — no auth, minimal chrome
// White-label path URLs also resolve on surveys.{client}.com/{publicPath}
// Embedded path URLs resolve on surveys.{client}.com/embed/{publicPath}
import { useMemo, useSyncExternalStore } from 'react'
import { parseSurveyHost } from '@shared/urls/surveyUrl.js'
import { normalizeSignupPlanId } from '@shared/billing/planCatalog.js'
import {
  ACCOUNT_LINK_VIEWS,
  appSiteOrigin,
  assignAppRoute,
  assignMarketingRoute,
  buildAppLocationHash,
  isAppSiteHost,
  isMarketingSiteHost,
  MARKETING_LEGAL_PATHS,
  resolveMarketingLegalView,
  usesSplitSiteHosts,
} from '@shared/urls/siteHosts.js'

const DASHBOARD = {
  view: 'dashboard',
  id: null,
  byPath: false,
  clientDomain: null,
  isEmbed: false,
  openExport: false,
  signupPlanId: null,
  surveyId: null,
  exportId: null,
}
const VIEWS = ['builder', 'preview', 'take', 'embed']

const PUBLIC_APP_VIEWS = ['home', ...MARKETING_LEGAL_PATHS, 'login', 'signup', ...ACCOUNT_LINK_VIEWS]
const APP_ONLY_VIEWS = ['login', 'signup', 'dashboard', 'builder', 'preview', 'export-download', ...ACCOUNT_LINK_VIEWS]
const PUBLIC_APP_HASH = new RegExp(`^#\\/(${PUBLIC_APP_VIEWS.join('|')})$`)

/** Views reached from an emailed one-time link (token in the hash query). */
export function isAccountLinkView(view) {
  return ACCOUNT_LINK_VIEWS.includes(view)
}

/** Strip trailing junk plain-text auto-linkers append after base64url tokens. */
function sanitizeAccountLinkToken(raw) {
  if (typeof raw !== 'string') return null
  const match = raw.trim().match(/^[A-Za-z0-9_-]+/)
  return match ? match[0] : null
}

function parsePublicAppHash(hash = '') {
  const path = hashPath(hash)
  const match = path.match(PUBLIC_APP_HASH)
  if (match) {
    return publicShellRoute(match[1], hashQuery(hash))
  }
  return null
}

export function isMarketingRoute(view) {
  return view === 'home' || view === 'dashboard'
}

function pathSlug(pathname = window.location.pathname) {
  const slug = pathname.replace(/^\//, '').split('/').filter(Boolean)[0]
  if (!slug || slug.includes('.')) return null
  return slug
}

function embedPathSlug(pathname = window.location.pathname) {
  const match = pathname.match(/^\/embed\/([^/]+)/)
  return match ? match[1] : null
}

function hashPath(hash = '') {
  return String(hash).split('?')[0]
}

function hashQuery(hash = '') {
  const q = String(hash).split('?')[1] || ''
  return new URLSearchParams(q)
}

function wantsExport(hash = '') {
  return hashQuery(hash).get('export') === '1'
}

function publicShellRoute(view, query = null) {
  return {
    view,
    id: null,
    byPath: false,
    clientDomain: null,
    isEmbed: false,
    openExport: false,
    signupPlanId: view === 'signup' && query
      ? normalizeSignupPlanId(query.get('plan'))
      : null,
    token: isAccountLinkView(view) && query
      ? sanitizeAccountLinkToken(query.get('token'))
      : null,
    surveyId: null,
    exportId: null,
  }
}

function parseExportDownload(hash = '') {
  if (hashPath(hash) !== '#/export-download') return null
  const query = hashQuery(hash)
  return {
    view: 'export-download',
    id: null,
    byPath: false,
    clientDomain: null,
    isEmbed: false,
    openExport: false,
    signupPlanId: null,
    surveyId: query.get('surveyId') || null,
    exportId: query.get('exportId') || null,
    token: null,
  }
}

export function parseRoute(
  hash = window.location.hash,
  pathname = window.location.pathname,
  hostname = typeof window !== 'undefined' ? window.location.hostname : '',
) {
  const exportDownload = parseExportDownload(hash)
  if (exportDownload) return exportDownload

  const publicView = parsePublicAppHash(hash)
  if (publicView) return publicView

  const legalView = resolveMarketingLegalView(pathname, hash, hostname)
  if (legalView) return publicShellRoute(legalView)

  const openExport = wantsExport(hash)
  const [, view, id] = hashPath(hash).match(/^#\/([a-z]+)\/([^/]+)$/) || []
  if (view === 'embed') {
    return { view: 'take', id, byPath: false, clientDomain: null, isEmbed: true, openExport: false, signupPlanId: null, surveyId: null, exportId: null }
  }
  if (VIEWS.includes(view)) {
    return {
      view,
      id,
      byPath: false,
      clientDomain: null,
      isEmbed: false,
      openExport: view === 'builder' && openExport,
      signupPlanId: null,
      surveyId: null,
      exportId: null,
    }
  }

  const clientDomain = parseSurveyHost(hostname)
  const embedSlug = clientDomain ? embedPathSlug(pathname) : null
  if (embedSlug) {
    return {
      view: 'take',
      id: embedSlug,
      byPath: true,
      clientDomain,
      isEmbed: true,
      openExport: false,
      signupPlanId: null,
    }
  }

  const slug = clientDomain ? pathSlug(pathname) : null
  if (slug) {
    return {
      view: 'take',
      id: slug,
      byPath: true,
      clientDomain,
      isEmbed: false,
      openExport: false,
      signupPlanId: null,
    }
  }

  return DASHBOARD
}

export function parseTakeHash() {
  const { view, id } = parseRoute()
  return view === 'take' ? id : null
}

function setHash(hash) {
  if (window.location.hash !== hash) window.location.hash = hash
}

/** Full URL for respondent preview in a new tab (app host in split production). */
export function previewTabUrl(surveyId) {
  if (!surveyId) return ''
  const hash = buildAppLocationHash('preview', surveyId)
  const origin = usesSplitSiteHosts() ? appSiteOrigin() : window.location.origin
  const path = usesSplitSiteHosts() ? '' : window.location.pathname
  return `${origin}${path}${hash}`
}

export function openPreviewTab(surveyId) {
  const url = previewTabUrl(surveyId)
  if (!url) return
  window.open(url, '_blank', 'noopener,noreferrer')
}

/** Navigate — same-origin hash, or cross-origin assign in production split. */
export function nav(view, id, opts = {}) {
  const split = usesSplitSiteHosts()
  const onMarketing = isMarketingSiteHost()
  const onApp = isAppSiteHost()

  if (split && onMarketing && APP_ONLY_VIEWS.includes(view)) {
    assignAppRoute(view, id, opts)
    return
  }

  if (split && onApp && view === 'home') {
    assignMarketingRoute('#/home')
    return
  }

  if (view === 'dashboard') {
    if (split && onMarketing) {
      assignAppRoute('dashboard')
      return
    }
    setHash('#/')
    return
  }

  if (PUBLIC_APP_VIEWS.includes(view)) {
    let hash = `#/${view}`
    if (view === 'signup' && opts.plan) {
      hash += `?plan=${encodeURIComponent(normalizeSignupPlanId(opts.plan))}`
    }
    if (isAccountLinkView(view) && opts.token) {
      hash += `?token=${encodeURIComponent(opts.token)}`
    }
    setHash(hash)
    return
  }

  let hash = `#/${view}/${id}`
  if (opts.export && view === 'builder') hash += '?export=1'
  setHash(hash)
}

/** Public marketing homepage (rescopesurveys.com in production). */
export function navMarketingHome() {
  if (usesSplitSiteHosts() && isAppSiteHost()) {
    assignMarketingRoute('#/home')
    return
  }
  nav('home')
}

function subscribe(onChange) {
  const handler = () => onChange()
  window.addEventListener('hashchange', handler)
  window.addEventListener('popstate', handler)
  return () => {
    window.removeEventListener('hashchange', handler)
    window.removeEventListener('popstate', handler)
  }
}

/** Current route, re-read whenever the hash or pathname changes. */
export function useRoute() {
  const locationKey = useSyncExternalStore(subscribe, () =>
    `${window.location.hash}|${window.location.pathname}`,
  )
  return useMemo(() => {
    const [hash, pathname] = locationKey.split('|')
    return parseRoute(hash, pathname)
  }, [locationKey])
}
