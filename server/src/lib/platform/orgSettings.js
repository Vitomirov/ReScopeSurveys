/**
 * Organization settings JSON helpers.
 * Read and patch the `organizations.settings` blob: survey domain, brand kit,
 * embed origins, and DNS domain verification state.
 */
import { normalizeSurveyDomain } from '../../../../shared/urls/surveyUrl.js'
import { validateBrandTheme, cloneDefaultBrandTheme } from '../../../../shared/branding/brandTheme.js'
import { normalizeEmbedOrigin } from '../../../../shared/branding/embedProtocol.js'
import {
  normalizeDomainVerification,
  resolveVerifiedSurveyDomain,
} from '../../../../shared/branding/domainVerification.js'
import { canUseCustomDomain } from '../../../../shared/billing/planFeatures.js'

export function readSurveyDomain(settings) {
  if (!settings || typeof settings !== 'object') return ''
  return normalizeSurveyDomain(settings.surveyDomain) || ''
}

export function readBrandKit(settings) {
  if (!settings?.brandKit) return null
  return validateBrandTheme(settings.brandKit, { requireAccessible: false }).theme
}

/** Server-generated Google-compliant favicon (not editable in brand kit UI). */
export function readBrandFavicon(settings) {
  const raw = settings?.brandFavicon
  if (!raw || typeof raw !== 'object') return null
  const pngDataUrl = typeof raw.pngDataUrl === 'string' ? raw.pngDataUrl : ''
  if (!/^data:image\/png;base64,/.test(pngDataUrl)) return null
  return {
    pngDataUrl,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    sourceLogoUrl: typeof raw.sourceLogoUrl === 'string' ? raw.sourceLogoUrl : null,
  }
}

export function readEmbedAllowedOrigins(settings) {
  if (!settings || !Array.isArray(settings.embedAllowedOrigins)) return []
  return [...new Set(settings.embedAllowedOrigins.map(normalizeEmbedOrigin).filter(Boolean))]
}

export function readDomainVerification(settings) {
  return normalizeDomainVerification(settings?.domainVerification, {
    domain: readSurveyDomain(settings),
  })
}

/** Effective custom domain — only when enterprise plan and DNS verified. */
export function readEffectiveSurveyDomain(settings, planId = 'starter') {
  const requested = readSurveyDomain(settings)
  if (!canUseCustomDomain(planId)) return ''
  return resolveVerifiedSurveyDomain({
    surveyDomain: requested,
    domainVerification: readDomainVerification(settings),
    planAllowsCustomDomain: true,
  })
}

export function patchOrgSettings(settings, {
  surveyDomain,
  brandKit,
  brandFavicon,
  embedAllowedOrigins,
  domainVerification,
} = {}) {
  const next = settings && typeof settings === 'object' ? { ...settings } : {}
  if (surveyDomain !== undefined) {
    const normalized = normalizeSurveyDomain(surveyDomain)
    if (normalized) next.surveyDomain = normalized
    else delete next.surveyDomain
  }
  if (brandKit !== undefined) {
    if (brandKit == null) delete next.brandKit
    else next.brandKit = validateBrandTheme(brandKit, { requireAccessible: false }).theme
  }
  if (brandFavicon !== undefined) {
    if (brandFavicon == null) delete next.brandFavicon
    else {
      const normalized = readBrandFavicon({ brandFavicon })
      if (normalized) next.brandFavicon = normalized
      else delete next.brandFavicon
    }
  }
  if (embedAllowedOrigins !== undefined) {
    if (!embedAllowedOrigins?.length) delete next.embedAllowedOrigins
    else {
      next.embedAllowedOrigins = [...new Set(
        embedAllowedOrigins.map(normalizeEmbedOrigin).filter(Boolean),
      )]
    }
  }
  if (domainVerification !== undefined) {
    if (domainVerification == null) delete next.domainVerification
    else {
      next.domainVerification = normalizeDomainVerification(domainVerification, {
        domain: readSurveyDomain(next),
      })
    }
  }
  return next
}

export function defaultBrandKitPreview() {
  return cloneDefaultBrandTheme()
}
