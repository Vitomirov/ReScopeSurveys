/**
 * Public survey branding payload builder.
 * Merges org brand kit with per-survey theme overrides and computes which
 * platform-branding flags apply for anonymous survey takers.
 */
import { mergeBrandThemes, DEFAULT_BRAND_THEME } from '../../../../shared/branding/brandTheme.js'
import {
  canHidePlatformBranding,
  canUseBrandKit,
  mustShowPlatformBranding,
} from '../../../../shared/billing/planFeatures.js'
import { whiteLabelFaviconHref } from '../../../../shared/whiteLabelMeta.js'
import { readBrandKit, readBrandFavicon } from '../platform/orgSettings.js'

/** Build effective theme and flags for public taker responses. */
export function buildPublicBrandingPayload(
  orgSettings,
  survey,
  planId = 'starter',
  { organizationName = null } = {},
) {
  const orgTheme = readBrandKit(orgSettings)
  const brandingAllowed = canUseBrandKit(planId)

  let theme = { ...DEFAULT_BRAND_THEME }
  if (brandingAllowed) {
    theme = mergeBrandThemes(orgTheme || DEFAULT_BRAND_THEME, survey?.themeOverrides)
  }

  const logo = brandingAllowed
    ? (survey?.companyLogo || theme.logoUrl || null)
    : null

  const favicon = brandingAllowed ? readBrandFavicon(orgSettings) : null
  const faviconHref = favicon?.pngDataUrl
    ? whiteLabelFaviconHref(favicon.updatedAt)
    : null

  return {
    theme,
    logo,
    organizationName: organizationName || null,
    faviconHref,
    canHidePlatformBranding: canHidePlatformBranding(planId),
    mustShowPlatformBranding: mustShowPlatformBranding(planId),
    /** @deprecated Use mustShowPlatformBranding / canHidePlatformBranding */
    hidePlatformBranding: canHidePlatformBranding(planId),
  }
}
