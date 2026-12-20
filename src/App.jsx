import { useState, useEffect, lazy, Suspense } from 'react'
import { ErrorBoundary } from '@/components/shared/infra/ErrorBoundary'
import { PageLoader, useToast } from '@/components/ui'
import { INITIAL_STATE } from '@/store/initialState'
import { newSurveyId } from '@/store/id'
import { getSession, logout, refreshSessionFromApi } from '@/utils/data/authStore'
import { onAuthInvalidated } from '@/api/auth/authEvents'
import { AUTH_ERRORS } from '@/constants/auth/authCopy'
import { useApi } from '@/config/api'
import { prefetchForRoute } from '@/utils/routing/routePrefetch'
import { useRoute, nav, navMarketingHome, isMarketingRoute, isAccountLinkView, MARKETING_SHELL_VIEWS } from '@/utils/routing/appRoute'
import { isMarketingSiteHost, usesSplitSiteHosts, assignAppRoute } from '@shared/urls/siteHosts.js'
import { downloadExportCsv } from '@/api/survey/exports'
import { downloadCSV } from '@/utils/csvExport'
import { isNewSurveyDraft, markNewSurveyDraft } from '@/utils/data/surveyDrafts'
import {
  SURVEY_BUSY_LOAD,
  SURVEY_LOAD_ERROR,
  SURVEY_NOT_FOUND_MESSAGE,
  SURVEY_NOT_FOUND_TITLE,
} from '@/constants/survey/errors'
import { isRetryableStatus, retryDelayMs } from '@/utils/data/pendingResponse'

import { useSurveyBranding } from '@/hooks/useSurveyBranding'
import { isPlatformOwner } from '@/utils/platform/permissions'

const LoginPage        = lazy(() => import('@/components/auth/pages/LoginPage.jsx'))
const AccountLinkPage  = lazy(() => import('@/components/auth/pages/AccountLinkPage.jsx'))
const MustChangePasswordPage = lazy(() => import('@/components/auth/pages/MustChangePasswordPage.jsx'))
const MarketingPage    = lazy(() => import('@/website/MarketingPage.jsx'))
const PrivacyPage      = lazy(() => import('@/website/PrivacyPage.jsx'))
const TermsPage        = lazy(() => import('@/website/TermsPage.jsx'))
const Dashboard        = lazy(() => import('@/components/dashboard/shell/Dashboard.jsx'))
const PlatformConsole  = lazy(() => import('@/components/dashboard/shell/PlatformConsole.jsx'))
const SurveyBuilder    = lazy(() => import('@/components/builder/shell/SurveyBuilder.jsx'))
const SurveyPreview    = lazy(() => import('@/components/taker/SurveyPreview.jsx'))
const SubscriptionEndingNotice = lazy(() =>
  import('@/components/dashboard/shell/SubscriptionEndingNotice.jsx'),
)

/** Logged-in org chrome — trial/subscription ending notice over every app screen. */
function OrgAppShell({ session, children }) {
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <SubscriptionEndingNotice session={session} />
      </Suspense>
    </>
  )
}

/** Load the survey named by the route — public payload for the taker link. */
async function fetchEntry(view, id, { byPath = false, clientDomain = null, isEmbed = false } = {}) {
  if (view === 'preview' && id) {
    const { readPreviewSnapshot } = await import('@/utils/routing/previewSnapshot')
    const snap = readPreviewSnapshot(id)
    if (snap) {
      return { id, survey: snap.survey, items: snap.items, revision: null }
    }
  }

  if (useApi) {
    const { getSurvey, getPublicSurvey, getPublicSurveyByPath, payloadToLibraryEntry } =
      await import('@/api/survey/surveys')
    const embedOpts = { embed: isEmbed }
    const payload = view === 'take'
      ? (byPath
        ? await getPublicSurveyByPath(id, clientDomain, embedOpts)
        : await getPublicSurvey(id, embedOpts))
      : await getSurvey(id)
    return payloadToLibraryEntry(id, payload)
  }
  const { loadSurvey, loadSurveyByPublicPath } = await import('@/utils/data/surveyLibrary')
  if (view === 'take' && byPath) return loadSurveyByPublicPath(id, clientDomain)
  return loadSurvey(id)
}

/** Survey for the current route: 'loading' | 'busy' | 'ready' | 'missing' | 'error'. */
function useSurveyEntry(view, id, { byPath = false, clientDomain = null, isEmbed = false } = {}) {
  const [state, setState] = useState(() => ({ status: id ? 'loading' : 'ready', entry: null }))

  useEffect(() => {
    if (!id) { setState({ status: 'ready', entry: null }); return }
    if (useApi && view === 'builder' && isNewSurveyDraft(id)) {
      setState({ status: 'missing', entry: null })
      return
    }
    let alive = true
    let timer = null
    let attempt = 0

    const run = () => {
      setState({ status: attempt === 0 ? 'loading' : 'busy', entry: null })
      fetchEntry(view, id, { byPath, clientDomain, isEmbed })
        .then(entry => {
          if (!alive) return
          setState({ status: entry ? 'ready' : 'missing', entry })
        })
        .catch(err => {
          if (!alive) return
          const retryPublic = view === 'take' && isRetryableStatus(err?.status)
          if (!retryPublic) {
            setState({ status: err?.status === 404 ? 'missing' : 'error', entry: null })
            return
          }
          attempt += 1
          setState({ status: 'busy', entry: null })
          timer = setTimeout(run, retryDelayMs({ retryAfterSeconds: err?.retryAfter, attempt }))
        })
    }

    run()
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
  }, [view, id, byPath, clientDomain, isEmbed])

  return state
}

/** Shared shell — error recovery around a lazily loaded view. */
function Page({ title, label, onReset, children }) {
  return (
    <ErrorBoundary title={title} onReset={onReset}>
      <Suspense fallback={<PageLoader label={label} />}>{children}</Suspense>
    </ErrorBoundary>
  )
}

function SurveyNotice({ title, message }) {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h2 className="text-xl font-bold text-ink-800 mb-2">{title}</h2>
        <p className="text-ink-500 mb-4">{message}</p>
      </div>
    </div>
  )
}

function NotFound({ onBack }) {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-6">
      <div className="max-w-md text-center">
        <div className="text-5xl mb-4">🔍</div>
        <h2 className="text-xl font-bold text-ink-800 mb-2">{SURVEY_NOT_FOUND_TITLE}</h2>
        <p className="text-ink-500 mb-4">{SURVEY_NOT_FOUND_MESSAGE}</p>
        {onBack && (
          <button type="button" onClick={onBack} className="text-brand-600 hover:text-brand-700 font-medium">
            Back to dashboard
          </button>
        )}
      </div>
    </div>
  )
}

/** Existing survey, or a blank draft that autosaves under the route's id. */
function builderState(id, entry) {
  return {
    ...INITIAL_STATE,
    survey: entry?.survey || { ...INITIAL_STATE.survey, id },
    items:  entry?.items || [],
  }
}

function PreviewPage({ entry, onClose }) {
  const branding = useSurveyBranding(entry?.survey, { enabled: Boolean(entry?.survey) })
  return (
    <SurveyPreview
      survey={entry.survey}
      items={entry.items || []}
      onClose={onClose}
      isPublic={false}
      branding={branding}
    />
  )
}

export default function App() {
  const [session, setSession] = useState(() => (useApi ? null : getSession()))
  const [authChecking, setAuthChecking] = useState(() => useApi)
  const { toast }             = useToast()
  const {
    view, id, byPath, clientDomain, isEmbed, openExport, signupPlanId, token,
    surveyId: exportSurveyId, exportId,
  } = useRoute()
  const isPublic              = view === 'take'
  const ownerSession          = isPlatformOwner(session)
  const { status, entry }     = useSurveyEntry(
    view,
    (isPublic || (session && !ownerSession)) ? id : null,
    { byPath, clientDomain, isEmbed },
  )

  useEffect(() => {
    if (!useApi || isPublic) {
      if (!useApi) setSession(getSession())
      setAuthChecking(false)
      return
    }
    let alive = true
    refreshSessionFromApi().then(next => {
      if (!alive) return
      setSession(next)
      setAuthChecking(false)
      prefetchForRoute({ session: next })
    })
    return () => { alive = false }
  }, [isPublic])

  useEffect(() => {
    return onAuthInvalidated((code) => {
      logout()
      setSession(null)
      if (usesSplitSiteHosts() && !isMarketingSiteHost()) nav('login')
      else navMarketingHome()
      const message = code === 'TOKEN_EXPIRED'
        ? AUTH_ERRORS.sessionExpired
        : AUTH_ERRORS.sessionInvalid
      toast({ message, type: 'error', duration: 4500 })
    })
  }, [toast])

  useEffect(() => {
    prefetchForRoute({ session, publicSurveyId: isPublic ? id : null })
  }, [session, isPublic, id])

  useEffect(() => {
    if (!session) return
    // verify-email is allowed while signed in; the page navigates on its own.
    if (view === 'login' || view === 'signup' || (isAccountLinkView(view) && view !== 'verify-email')) {
      nav('dashboard')
    }
  }, [session, view])

  useEffect(() => {
    if (view !== 'export-download' || !session || !useApi) return
    let alive = true
    ;(async () => {
      try {
        if (!exportSurveyId || !exportId) {
          throw new Error('Missing export link parameters')
        }
        const { blob, filename } = await downloadExportCsv(exportSurveyId, exportId)
        if (!alive) return
        downloadCSV(blob, filename)
        toast({ message: 'Download started.', type: 'success' })
      } catch (err) {
        if (!alive) return
        toast({ message: err.message || 'Could not download export', type: 'error' })
      } finally {
        if (alive) nav('dashboard')
      }
    })()
    return () => { alive = false }
  }, [view, session, exportSurveyId, exportId, toast])

  useEffect(() => {
    if (!ownerSession) return
    if (view === 'builder' || view === 'preview') nav('dashboard')
  }, [ownerSession, view])

  useEffect(() => {
    if (!usesSplitSiteHosts() || session) return
    if (isMarketingSiteHost() && (view === 'login' || view === 'signup' || isAccountLinkView(view))) {
      assignAppRoute(view, null, view === 'signup' ? { plan: signupPlanId ?? 'free_trial' } : { token })
    }
  }, [session, view, signupPlanId, token])

  useEffect(() => {
    if (!usesSplitSiteHosts() || !session) return
    if (isMarketingSiteHost() && isMarketingRoute(view)) {
      assignAppRoute('dashboard')
    }
  }, [session, view])

  const goMarketing = () => navMarketingHome()
  const authMode = view === 'signup' ? 'signup' : 'login'
  const back = () => nav('dashboard')
  const onMarketingHost = isMarketingSiteHost()
  const splitHosts = usesSplitSiteHosts()

  if (isPublic) {
    if (status === 'loading') return <PageLoader label="Loading survey…" />
    if (status === 'busy') return <PageLoader label={SURVEY_BUSY_LOAD} />
    if (status === 'missing') return <NotFound />
    if (status !== 'ready') {
      return <SurveyNotice title="Survey unavailable" message={SURVEY_LOAD_ERROR} />
    }
    return (
      <Page title="Survey error" label="Loading survey…">
        <SurveyPreview
          survey={entry.survey}
          items={entry.items || []}
          onClose={null}
          isPublic
          isEmbed={isEmbed}
          branding={entry.branding}
          quotaFull={entry.quotaFull === true}
        />
      </Page>
    )
  }

  if (authChecking) {
    return <PageLoader label="Loading…" />
  }

  if (useApi && isAccountLinkView(view) && (!session || view === 'verify-email')) {
    if (splitHosts && onMarketingHost) {
      return <PageLoader label="Opening sign-in…" />
    }
    return (
      <Page title="Account error" label="Loading…">
        <AccountLinkPage
          view={view}
          token={token}
          session={session}
          onGoHome={goMarketing}
          onSessionUpdate={setSession}
          onLogin={(s) => { prefetchForRoute({ session: s }); setSession(s) }}
        />
      </Page>
    )
  }

  if (!session) {
    if (splitHosts && onMarketingHost && (view === 'login' || view === 'signup')) {
      return <PageLoader label="Opening sign-in…" />
    }

    const authGateViews = ['login', 'signup', 'builder', 'preview', 'export-download']
    if (authGateViews.includes(view) || (splitHosts && !onMarketingHost && !MARKETING_SHELL_VIEWS.includes(view))) {
      return (
        <Page title="Sign-in error" label="Loading…">
          <LoginPage
            initialMode={view === 'signup' ? 'signup' : 'login'}
            onGoHome={goMarketing}
            signupPlanId={signupPlanId ?? 'free_trial'}
            onLogin={(s) => { prefetchForRoute({ session: s }); setSession(s) }}
          />
        </Page>
      )
    }

    if (view === 'privacy') {
      return (
        <Page title="Privacy Policy" label="Loading policy…">
          <PrivacyPage isAuthenticated={false} />
        </Page>
      )
    }

    if (view === 'terms') {
      return (
        <Page title="Terms of Service" label="Loading terms…">
          <TermsPage isAuthenticated={false} />
        </Page>
      )
    }

    return (
      <Page title="Marketing" label="Loading site…">
        <MarketingPage isAuthenticated={false} />
      </Page>
    )
  }

  if (view === 'privacy') {
    return (
      <Page title="Privacy Policy" label="Loading policy…">
        <PrivacyPage isAuthenticated />
      </Page>
    )
  }

  if (view === 'terms') {
    return (
      <Page title="Terms of Service" label="Loading terms…">
        <TermsPage isAuthenticated />
      </Page>
    )
  }

  if (useApi && session.mustChangePassword) {
    return (
      <Page title="Password update" label="Loading…">
        <MustChangePasswordPage
          session={session}
          onSessionUpdate={setSession}
          onLogout={() => setSession(null)}
        />
      </Page>
    )
  }

  if (view === 'export-download') {
    return <PageLoader label="Downloading export…" />
  }

  if (session?.canUseBuilder === false && !ownerSession) {
    return (
      <OrgAppShell session={session}>
        <Page title="Panel access" label="Loading account…" onReset={back}>
          <Dashboard
            session={session}
            onSessionUpdate={setSession}
            onLogout={() => { logout(); setSession(null); navMarketingHome() }}
            onNewSurvey={() => {}}
            onOpenSurvey={() => {}}
            onPreviewSurvey={() => {}}
            panelOnly
          />
        </Page>
      </OrgAppShell>
    )
  }

  if (ownerSession) {
    return (
      <Page title="Platform console error" label="Loading platform console…" onReset={back}>
        <PlatformConsole
          session={session}
          onSessionUpdate={setSession}
          onLogout={() => { logout(); setSession(null); navMarketingHome() }}
        />
      </Page>
    )
  }

  if (view === 'home') {
    if (splitHosts && !onMarketingHost) {
      return (
        <OrgAppShell session={session}>
          <Page title="Dashboard error" label="Loading dashboard…" onReset={back}>
            <Dashboard
              session={session}
              onSessionUpdate={setSession}
              onLogout={() => { logout(); setSession(null); navMarketingHome() }}
              onNewSurvey={() => {
                const surveyId = newSurveyId()
                markNewSurveyDraft(surveyId)
                nav('builder', surveyId)
              }}
              onOpenSurvey={(surveyId, opts) => nav('builder', surveyId, opts)}
              onPreviewSurvey={(surveyId) => nav('preview', surveyId)}
            />
          </Page>
        </OrgAppShell>
      )
    }
    return (
      <Page title="Marketing" label="Loading site…">
        <MarketingPage isAuthenticated />
      </Page>
    )
  }

  if (view === 'builder') {
    if (status === 'loading') {
      return (
        <OrgAppShell session={session}>
          <PageLoader label="Loading builder…" />
        </OrgAppShell>
      )
    }
    if (status === 'error') {
      return (
        <OrgAppShell session={session}>
          <NotFound onBack={back} />
        </OrgAppShell>
      )
    }
    return (
      <OrgAppShell session={session}>
        <Page title="Builder error" label="Loading builder…" onReset={back}>
          <SurveyBuilder
            key={id}
            initialState={builderState(id, entry)}
            initialRevision={entry?.revision ?? null}
            surveyOwnerId={entry?.ownerId ?? null}
            onBackToDashboard={back}
            openExport={openExport}
          />
        </Page>
      </OrgAppShell>
    )
  }

  if (view === 'preview') {
    if (status === 'loading') {
      return (
        <OrgAppShell session={session}>
          <PageLoader label="Loading preview…" />
        </OrgAppShell>
      )
    }
    if (status !== 'ready') {
      return (
        <OrgAppShell session={session}>
          <NotFound onBack={back} />
        </OrgAppShell>
      )
    }
    return (
      <OrgAppShell session={session}>
        <Page title="Preview error" label="Loading preview…" onReset={back}>
          <PreviewPage entry={entry} onClose={back} />
        </Page>
      </OrgAppShell>
    )
  }

  return (
    <OrgAppShell session={session}>
      <Page title="Dashboard error" label="Loading dashboard…" onReset={back}>
        <Dashboard
          session={session}
          onSessionUpdate={setSession}
          onLogout={() => { logout(); setSession(null); navMarketingHome() }}
          onNewSurvey={() => {
            const surveyId = newSurveyId()
            markNewSurveyDraft(surveyId)
            nav('builder', surveyId)
          }}
          onOpenSurvey={(surveyId, opts) => nav('builder', surveyId, opts)}
          onPreviewSurvey={(surveyId) => nav('preview', surveyId)}
        />
      </Page>
    </OrgAppShell>
  )
}
