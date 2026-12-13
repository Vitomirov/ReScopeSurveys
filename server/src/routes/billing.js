/**
 * Billing and vendor administration routes.
 * Org-admin billing overview, brand kit, domain verification, plan changes,
 * and invoices. Vendor (platform owner) routes manage all organizations
 * cross-tenant.
 */
import { requireRole, requirePlatformOwner } from '../lib/auth/authz.js'
import { ROLES } from '../lib/auth/roles.js'
import {
  serializeSubscription,
  serializeInvoice,
  planById,
} from '../lib/billing/billingPlans.js'
import { ensureOrgBilling, provisionOrgBilling } from '../lib/billing/billingDefaults.js'
import {
  accessRequestFromSettings,
  accessStatusFromSettings,
  isOrgAccessApproved,
  withAccessStatus,
} from '../lib/auth/orgAccess.js'
import { grantFromFlags, resolveProductGrant } from '../lib/auth/productAccess.js'
import { planDisplayName } from '../../../shared/billing/planCatalog.js'
import { isEnterprisePlan } from '../../../shared/urls/surveyUrl.js'
import {
  panelAvailableForOrg,
  patchOrgEntitlements,
  readOrgEntitlements,
} from '../../../shared/billing/orgEntitlements.js'
import {
  readSurveyDomain,
  readEffectiveSurveyDomain,
  patchOrgSettings,
  readBrandKit,
  readBrandFavicon,
  readEmbedAllowedOrigins,
  readDomainVerification,
} from '../lib/platform/orgSettings.js'
import { checkDomainVerificationDns } from '../lib/platform/checkDomainVerificationDns.js'
import { sanitizeOrgBrandKit, sanitizeEmbedOrigins } from '../lib/branding/brandEnforcement.js'
import { generateSquareFavicon } from '../lib/branding/faviconGenerate.js'
import { planFeatureSummary } from '../../../shared/billing/planFeatures.js'
import { normalizeDomainVerification, defaultDomainVerification } from '../../../shared/branding/domainVerification.js'
import {
  countOrgBillingNotifications,
  markOrgBillingSeen,
} from '../lib/billing/billingNotifications.js'
import { buildPlanChangeOptions, applyPlanChange } from '../lib/billing/changePlan.js'
import {
  buildBillingRequest,
  clearBillingRequest,
  saveBillingRequest,
  serializeBillingRequest,
  withBillingRequest,
} from '../lib/billing/billingRequests.js'
import {
  notifyTrialExpiredIfNeeded,
  readTrialExpiredNotifiedAt,
  withTrialExpiredNotifiedAt,
} from '../lib/billing/trialExpiryNotice.js'
import { isTrialExpired } from '../../../shared/billing/subscriptionEnding.js'
import {
  notifyPlatformOwnersOfBillingRequest,
  sendVerificationEmail,
} from '../lib/auth/accountLinks.js'
import { deleteOrganization } from '../lib/platform/deleteOrganization.js'
import { appendAudit } from '../lib/audit.js'
import { loadConfig } from '../config.js'

const adminOnly = requireRole(ROLES.ADMIN)

const pendingAdminSelect = {
  where: { role: ROLES.ADMIN },
  take: 1,
  orderBy: { createdAt: 'asc' },
  select: { name: true, email: true },
}

const vendorTeamSelect = {
  orderBy: [{ createdAt: 'asc' }],
  select: {
    id: true,
    name: true,
    email: true,
    role: true,
    canUseBuilder: true,
    canUsePanel: true,
    createdAt: true,
  },
}

function serializeVendorUser(user) {
  // Stored flags only — Include panel checkbox, not role.
  return {
    id: user.id,
    name: user.name || user.email,
    email: user.email,
    role: user.role,
    productGrant: grantFromFlags(user.canUseBuilder !== false, Boolean(user.canUsePanel)) || 'builder',
    createdAt: user.createdAt?.toISOString?.() ?? null,
  }
}

export async function registerBillingRoutes(app) {
  app.get('/api/billing/notifications', { preHandler: adminOnly }, async (request) => {
    return countOrgBillingNotifications(app.prisma, request.organizationId)
  })

  app.post('/api/billing/notifications/seen', { preHandler: adminOnly }, async (request) => {
    await markOrgBillingSeen(app.prisma, request.organizationId)
    return { ok: true }
  })

  app.get('/api/billing/overview', { preHandler: adminOnly }, async (request) => {
    const orgId = request.organizationId
    const [subscription, org, invoices, surveyCount, userCount] = await Promise.all([
      ensureOrgBilling(app.prisma, orgId),
      app.prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, name: true, settings: true },
      }),
      app.prisma.invoice.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      app.prisma.survey.count({ where: { organizationId: orgId } }),
      app.prisma.user.count({ where: { organizationId: orgId } }),
    ])

    let settings = org?.settings
    if (org) {
      const expiry = await notifyTrialExpiredIfNeeded(app, {
        organizationId: orgId,
        organizationName: org.name,
        settings,
        subscription,
        contactName: request.auth.user?.name || null,
        contactEmail: request.auth.user?.email || null,
      })
      settings = expiry.settings
    }

    return {
      subscription: serializeSubscription(subscription),
      surveyDomain: readEffectiveSurveyDomain(settings, subscription.planId),
      brandKit: readBrandKit(settings),
      embedAllowedOrigins: readEmbedAllowedOrigins(settings),
      planFeatures: planFeatureSummary(subscription.planId),
      billingRequest: serializeBillingRequest(settings),
      usage: {
        surveys: surveyCount,
        users: userCount,
      },
      invoices:     invoices.map(serializeInvoice),
    }
  })

  app.post('/api/billing/requests', { preHandler: adminOnly }, async (request, reply) => {
    const { type, targetPlanId, note } = request.body ?? {}
    const orgId = request.organizationId
    const [subscription, org] = await Promise.all([
      ensureOrgBilling(app.prisma, orgId),
      app.prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, name: true, settings: true },
      }),
    ])
    if (!org) return reply.code(404).send({ error: 'Organization not found' })

    const built = buildBillingRequest({
      type,
      targetPlanId,
      note,
      user: request.auth.user,
      currentPlanId: subscription.planId,
    })
    if (!built.ok) {
      return reply.code(400).send({ error: built.error, code: built.code })
    }

    const saved = await saveBillingRequest(app.prisma, orgId, built.request, org.settings)
    if (!saved.ok) {
      return reply.code(404).send({ error: saved.error, code: saved.code })
    }
    app.cache.invalidateOrg(orgId)

    const currentPlan = planById(subscription.planId)
    await notifyPlatformOwnersOfBillingRequest(app, {
      organizationName: org.name,
      requesterName: request.auth.user?.name || request.auth.user?.email,
      requesterEmail: request.auth.user?.email,
      currentPlanName: currentPlan?.name || subscription.planId,
      requestType: built.request.type,
      targetPlanId: built.request.targetPlanId,
      note: built.request.note,
      requestedAt: built.request.requestedAt,
    })

    return { billingRequest: saved.billingRequest }
  })

  app.delete('/api/billing/requests', { preHandler: adminOnly }, async (request, reply) => {
    const orgId = request.organizationId
    const org = await app.prisma.organization.findUnique({
      where: { id: orgId },
      select: { settings: true },
    })
    if (!org) return reply.code(404).send({ error: 'Organization not found' })
    if (!serializeBillingRequest(org.settings)) {
      return reply.code(404).send({ error: 'No pending request.', code: 'NO_REQUEST' })
    }

    await clearBillingRequest(app.prisma, orgId, org.settings)
    app.cache.invalidateOrg(orgId)
    return { ok: true, billingRequest: null }
  })

  app.get('/api/billing/brand', { preHandler: adminOnly }, async (request) => {
    const orgId = request.organizationId
    const [subscription, org] = await Promise.all([
      ensureOrgBilling(app.prisma, orgId),
      app.prisma.organization.findUnique({
        where: { id: orgId },
        select: { settings: true },
      }),
    ])
    return {
      planFeatures: planFeatureSummary(subscription.planId),
      brandKit: readBrandKit(org?.settings),
      embedAllowedOrigins: readEmbedAllowedOrigins(org?.settings),
    }
  })

  app.patch('/api/billing/brand', { preHandler: adminOnly }, async (request, reply) => {
    const orgId = request.organizationId
    const subscription = await ensureOrgBilling(app.prisma, orgId)
    const org = await app.prisma.organization.findUnique({ where: { id: orgId } })
    const { brandKit, embedAllowedOrigins } = request.body ?? {}

    const patch = {}
    if (brandKit !== undefined) {
      const { brandKit: sanitized, errors } = sanitizeOrgBrandKit(brandKit, subscription.planId)
      if (errors.length) return reply.code(403).send({ error: errors[0] })
      patch.brandKit = sanitized
      if (sanitized == null) {
        patch.brandFavicon = null
      } else if (sanitized.logoUrl) {
        const existingFavicon = readBrandFavicon(org.settings)
        const logoChanged = existingFavicon?.sourceLogoUrl !== sanitized.logoUrl
        if (logoChanged || !existingFavicon?.pngDataUrl) {
          const generated = await generateSquareFavicon(sanitized.logoUrl)
          if (generated) patch.brandFavicon = generated
          else if (logoChanged) patch.brandFavicon = null
        }
      } else {
        patch.brandFavicon = null
      }
    }
    if (embedAllowedOrigins !== undefined) {
      const { embedAllowedOrigins: sanitized, errors } = sanitizeEmbedOrigins(
        embedAllowedOrigins,
        subscription.planId,
      )
      if (errors.length) return reply.code(403).send({ error: errors[0] })
      patch.embedAllowedOrigins = sanitized
    }

    const settings = patchOrgSettings(org.settings, patch)
    await app.prisma.organization.update({
      where: { id: orgId },
      data: { settings },
    })
    app.cache.invalidateOrg(orgId)

    return {
      brandKit: readBrandKit(settings),
      embedAllowedOrigins: readEmbedAllowedOrigins(settings),
      planFeatures: planFeatureSummary(subscription.planId),
    }
  })

  app.get('/api/billing/domain-verification', { preHandler: adminOnly }, async (request) => {
    const orgId = request.organizationId
    const subscription = await ensureOrgBilling(app.prisma, orgId)
    const org = await app.prisma.organization.findUnique({
      where: { id: orgId },
      select: { settings: true },
    })
    const domain = readSurveyDomain(org?.settings)
    const verification = readDomainVerification(org?.settings)
    return {
      planFeatures: planFeatureSummary(subscription.planId),
      surveyDomain: domain,
      domainVerification: domain
        ? verification
        : defaultDomainVerification(''),
    }
  })

  app.post('/api/billing/domain-verification/init', { preHandler: adminOnly }, async (request, reply) => {
    const orgId = request.organizationId
    const subscription = await ensureOrgBilling(app.prisma, orgId)
    if (!planFeatureSummary(subscription.planId).customDomain) {
      return reply.code(403).send({ error: `Custom domain requires the ${planDisplayName('enterprise')} plan.` })
    }
    const org = await app.prisma.organization.findUnique({ where: { id: orgId } })
    const domain = readSurveyDomain(org?.settings)
    if (!domain) {
      return reply.code(400).send({ error: 'Survey domain must be configured first.' })
    }
    const token = `rescope-verify-${orgId.slice(0, 8)}`
    const verification = normalizeDomainVerification({
      domain,
      status: 'pending',
      txtRecord: `_rescope-verify.${domain}`,
      txtValue: token,
      verifiedAt: null,
      lastCheckedAt: null,
      failureReason: null,
    })
    const settings = patchOrgSettings(org.settings, { domainVerification: verification })
    await app.prisma.organization.update({ where: { id: orgId }, data: { settings } })
    app.cache.invalidateOrg(orgId)
    return { domainVerification: verification }
  })

  app.post('/api/billing/domain-verification/check', { preHandler: adminOnly }, async (request, reply) => {
    const orgId = request.organizationId
    const subscription = await ensureOrgBilling(app.prisma, orgId)
    if (!planFeatureSummary(subscription.planId).customDomain) {
      return reply.code(403).send({ error: `Custom domain requires the ${planDisplayName('enterprise')} plan.` })
    }
    const org = await app.prisma.organization.findUnique({ where: { id: orgId } })
    const current = readDomainVerification(org?.settings)
    if (!current.domain) {
      return reply.code(400).send({ error: 'Domain verification not initialized.' })
    }

    if (request.body?.forceVerified === true && !loadConfig().isDev) {
      return reply.code(400).send({ error: 'forceVerified is not allowed in production.' })
    }

    const forceVerified = request.body?.forceVerified === true
    const now = new Date().toISOString()
    let matched = false
    let failureReason = 'DNS TXT record not found.'

    if (forceVerified && loadConfig().isDev) {
      matched = true
      failureReason = null
    } else {
      try {
        const dnsResult = await checkDomainVerificationDns(current)
        matched = dnsResult.matched
        failureReason = dnsResult.failureReason
      } catch (err) {
        request.log.error(err)
        failureReason = 'DNS lookup failed. Try again in a few minutes.'
      }
    }

    const verification = normalizeDomainVerification({
      ...current,
      status: matched ? 'verified' : 'pending',
      verifiedAt: matched ? (current.verifiedAt || now) : null,
      lastCheckedAt: now,
      failureReason: matched ? null : failureReason,
    })
    const settings = patchOrgSettings(org.settings, { domainVerification: verification })
    await app.prisma.organization.update({ where: { id: orgId }, data: { settings } })
    app.cache.invalidateOrg(orgId)
    return { domainVerification: verification }
  })

  app.get('/api/billing/invoices', { preHandler: adminOnly }, async (request) => {
    const rows = await app.prisma.invoice.findMany({
      where: { organizationId: request.organizationId },
      orderBy: { createdAt: 'desc' },
    })
    return { invoices: rows.map(serializeInvoice) }
  })

  app.get('/api/billing/plans', { preHandler: adminOnly }, async (request) => {
    return buildPlanChangeOptions(app.prisma, request.organizationId)
  })

  app.patch('/api/billing/subscription', { preHandler: adminOnly }, async (request, reply) => {
    const { planId } = request.body ?? {}
    if (!planId || typeof planId !== 'string') {
      return reply.code(400).send({ error: 'planId is required.' })
    }

    const result = await applyPlanChange(app.prisma, request.organizationId, planId)
    if (!result.ok) {
      return reply.code(result.blockers?.length ? 409 : 400).send({
        error: result.error,
        code: result.code,
        blockers: result.blockers,
      })
    }
    app.cache.invalidateOrg(request.organizationId)

    const invoices = await app.prisma.invoice.findMany({
      where: { organizationId: request.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 12,
    })

    return {
      subscription: result.subscription,
      planFeatures: result.planFeatures,
      usage: result.usage,
      invoice: result.invoice,
      direction: result.direction,
      invoices: invoices.map(serializeInvoice),
    }
  })
}

export async function registerVendorRoutes(app) {
  app.get('/api/vendor/organizations', { preHandler: requirePlatformOwner }, async () => {
    const orgs = await app.prisma.organization.findMany({
      orderBy: { name: 'asc' },
      include: {
        subscription: true,
        users: pendingAdminSelect,
        _count: { select: { users: true, surveys: true } },
      },
    })

    return {
      organizations: orgs.map(org => {
        const accessStatus = accessStatusFromSettings(org.settings)
        return {
          id:           org.id,
          name:         org.name,
          createdAt:    org.createdAt.toISOString(),
          userCount:    org._count.users,
          surveyCount:  org._count.surveys,
          accessStatus,
          accessRequest: accessRequestFromSettings(org, org.users[0] || null),
          billingRequest: serializeBillingRequest(org.settings),
          trialExpired: isTrialExpired(org.subscription),
          subscription: org.subscription
            ? serializeSubscription(org.subscription)
            : null,
        }
      }),
    }
  })

  app.get('/api/vendor/organizations/:orgId', { preHandler: requirePlatformOwner }, async (request, reply) => {
    const org = await app.prisma.organization.findUnique({
      where: { id: request.params.orgId },
      include: {
        subscription: true,
        users: vendorTeamSelect,
        invoices: { orderBy: { createdAt: 'desc' }, take: 24 },
        _count: { select: { users: true, surveys: true, responses: true } },
      },
    })
    if (!org) return reply.code(404).send({ error: 'Organization not found' })

    const accessStatus = accessStatusFromSettings(org.settings)
    const primaryAdmin = org.users.find(u => u.role === ROLES.ADMIN) || org.users[0] || null
    // Do not start a trial while the org is still waiting for approval.
    let subscription = org.subscription
    if (!subscription && isOrgAccessApproved(org.settings)) {
      subscription = await ensureOrgBilling(app.prisma, org.id)
    }

    let settings = org.settings
    if (subscription) {
      const access = accessRequestFromSettings(org, primaryAdmin)
      const expiry = await notifyTrialExpiredIfNeeded(app, {
        organizationId: org.id,
        organizationName: org.name,
        settings,
        subscription,
        contactName: access?.name || primaryAdmin?.name || null,
        contactEmail: access?.email || primaryAdmin?.email || null,
      })
      settings = expiry.settings
    }

    return {
      organization: {
        id:           org.id,
        name:         org.name,
        createdAt:    org.createdAt.toISOString(),
        userCount:    org._count.users,
        surveyCount:  org._count.surveys,
        responseCount: org._count.responses,
        surveyDomain: readSurveyDomain(settings),
        accessStatus,
        // Always include signup/contact snapshot so approved orgs keep website + email.
        accessRequest: accessRequestFromSettings({ ...org, settings }, primaryAdmin),
        billingRequest: serializeBillingRequest(settings),
        trialExpired: isTrialExpired(subscription),
      },
      users: org.users.map(serializeVendorUser),
      entitlements: readOrgEntitlements(settings),
      panelAvailable: Boolean(
        subscription && panelAvailableForOrg(subscription.planId, settings),
      ),
      subscription: subscription ? serializeSubscription(subscription) : null,
      invoices:     org.invoices.map(serializeInvoice),
    }
  })

  app.patch('/api/vendor/organizations/:orgId/users/:userId', { preHandler: requirePlatformOwner }, async (request, reply) => {
    const { productGrant } = request.body ?? {}
    if (productGrant == null) {
      return reply.code(400).send({ error: 'productGrant is required.' })
    }

    const org = await app.prisma.organization.findUnique({
      where: { id: request.params.orgId },
      select: { id: true, settings: true },
    })
    if (!org) return reply.code(404).send({ error: 'Organization not found' })
    if (!isOrgAccessApproved(org.settings)) {
      return reply.code(400).send({
        error: 'Approve this organization before changing user access.',
        code: 'ACCESS_PENDING',
      })
    }

    const existing = await app.prisma.user.findFirst({
      where: { id: request.params.userId, organizationId: org.id },
    })
    if (!existing) return reply.code(404).send({ error: 'User not found' })

    const access = await resolveProductGrant(app.prisma, org.id, productGrant)
    if (!access.ok) return reply.code(403).send({ error: access.error, code: access.code })

    const row = await app.prisma.user.update({
      where: { id: existing.id },
      data: {
        canUseBuilder: access.canUseBuilder,
        canUsePanel: access.canUsePanel,
      },
    })
    app.cache.invalidateUser(existing.id)

    return { user: serializeVendorUser(row) }
  })

  app.post('/api/vendor/organizations/:orgId/approve', { preHandler: requirePlatformOwner }, async (request, reply) => {
    const org = await app.prisma.organization.findUnique({
      where: { id: request.params.orgId },
    })
    if (!org) return reply.code(404).send({ error: 'Organization not found' })

    const wasPending = !isOrgAccessApproved(org.settings)
    const settings = withAccessStatus(org.settings, 'approved')
    const updated = await app.prisma.organization.update({
      where: { id: org.id },
      data: { settings },
    })
    const subscription = await provisionOrgBilling(app.prisma, org.id)
    app.cache.invalidateOrg(org.id)

    await appendAudit(app.prisma, {
      organizationId: org.id,
      actorId: request.auth.userId,
      action: 'organization.approve',
      targetEntity: 'Organization',
      targetId: org.id,
    })

    // Confirmation mail starts after approval — signup only alerts platform owners.
    if (wasPending) {
      const unverified = await app.prisma.user.findMany({
        where: { organizationId: org.id, emailVerifiedAt: null },
        select: { id: true, email: true, name: true, username: true, organizationId: true },
      })
      await Promise.all(unverified.map((user) =>
        sendVerificationEmail(app, user).catch((err) =>
          request.log.error(err, 'verification email failed after org approve'),
        ),
      ))
    }

    // Client already has the team list; only refresh access + billing after approve.
    return {
      organization: {
        id:           updated.id,
        name:         updated.name,
        createdAt:    updated.createdAt.toISOString(),
        surveyDomain: readSurveyDomain(updated.settings),
        accessStatus: accessStatusFromSettings(updated.settings),
        accessRequest: accessRequestFromSettings(updated),
      },
      subscription: serializeSubscription(subscription),
    }
  })

  app.patch('/api/vendor/organizations/:orgId/subscription', { preHandler: requirePlatformOwner }, async (request, reply) => {
    const {
      planId,
      status,
      seats,
      priceCents,
      currentPeriodEnd,
      surveyDomain,
      panelIncluded,
      customAutoExportIncluded,
    } = request.body ?? {}
    const org = await app.prisma.organization.findUnique({
      where: { id: request.params.orgId },
    })
    if (!org) return reply.code(404).send({ error: 'Organization not found' })
    if (!isOrgAccessApproved(org.settings)) {
      return reply.code(400).send({
        error: 'Approve this organization before managing its subscription.',
        code: 'ACCESS_PENDING',
      })
    }

    await ensureOrgBilling(app.prisma, org.id)

    const data = {}
    if (planId != null) {
      data.planId = planId
      const plan = planById(planId)
      if (plan) {
        data.seats = plan.seats
        data.priceCents = plan.priceCents
      }
    }
    if (status != null) data.status = status
    if (seats != null && planId == null) data.seats = Number(seats)
    if (priceCents != null && planId == null) data.priceCents = Number(priceCents)
    if (currentPeriodEnd != null) data.currentPeriodEnd = new Date(currentPeriodEnd)

    const updated = await app.prisma.subscription.update({
      where: { organizationId: org.id },
      data,
    })
    app.cache.invalidateOrg(org.id)

    let nextSettings = org.settings
    let organizationSurveyDomain = readSurveyDomain(org.settings)
    let settingsDirty = false

    if (surveyDomain !== undefined) {
      nextSettings = patchOrgSettings(nextSettings, { surveyDomain })
      organizationSurveyDomain = readSurveyDomain(nextSettings)
      settingsDirty = true
    }

    // Fulfilling a vendor subscription edit clears any pending plan/cancel request.
    if (serializeBillingRequest(nextSettings)) {
      nextSettings = withBillingRequest(nextSettings, null)
      settingsDirty = true
    }

    if (readTrialExpiredNotifiedAt(nextSettings) && !isTrialExpired(updated)) {
      nextSettings = withTrialExpiredNotifiedAt(nextSettings, null)
      settingsDirty = true
    }

    const effectivePlanId = updated.planId
    const entitlementPatch = {}
    if (panelIncluded !== undefined) entitlementPatch.panelIncluded = Boolean(panelIncluded)
    if (customAutoExportIncluded !== undefined) {
      entitlementPatch.customAutoExportIncluded = Boolean(customAutoExportIncluded)
    }
    if (Object.keys(entitlementPatch).length) {
      if (!isEnterprisePlan(effectivePlanId)) {
        return reply.code(400).send({
          error: `Agency entitlements apply only on the ${planDisplayName('enterprise')} plan.`,
          code: 'ENTITLEMENTS_AGENCY_ONLY',
        })
      }
      nextSettings = patchOrgEntitlements(nextSettings, entitlementPatch)
      settingsDirty = true
      await appendAudit(app.prisma, {
        organizationId: org.id,
        actorId: request.auth.userId,
        action: 'organization.entitlements',
        targetEntity: 'Organization',
        targetId: org.id,
      })
    }

    if (settingsDirty) {
      await app.prisma.organization.update({
        where: { id: org.id },
        data: { settings: nextSettings },
      })
      app.cache.invalidateOrg(org.id)
    }

    if (entitlementPatch.panelIncluded !== undefined) {
      const includePanel = Boolean(entitlementPatch.panelIncluded)
      const updatedUsers = await app.prisma.user.updateMany({
        where: { organizationId: org.id },
        data: { canUsePanel: includePanel },
      })
      if (updatedUsers.count > 0) {
        const members = await app.prisma.user.findMany({
          where: { organizationId: org.id },
          select: { id: true },
        })
        members.forEach((member) => app.cache.invalidateUser(member.id))
      }
    }

    return {
      subscription: serializeSubscription(updated),
      surveyDomain: organizationSurveyDomain,
      billingRequest: serializeBillingRequest(nextSettings),
      trialExpired: isTrialExpired(updated),
      entitlements: readOrgEntitlements(nextSettings),
      panelAvailable: panelAvailableForOrg(updated.planId, nextSettings),
    }
  })

  app.post('/api/vendor/organizations/:orgId/invoices', { preHandler: requirePlatformOwner }, async (request, reply) => {
    const org = await app.prisma.organization.findUnique({
      where: { id: request.params.orgId },
    })
    if (!org) return reply.code(404).send({ error: 'Organization not found' })

    const {
      amountCents, currency, status, description,
      periodStart, periodEnd, dueDate,
    } = request.body ?? {}

    if (amountCents == null || Number.isNaN(Number(amountCents))) {
      return reply.code(400).send({ error: 'amountCents is required.' })
    }

    const row = await app.prisma.invoice.create({
      data: {
        organizationId: org.id,
        amountCents:    Number(amountCents),
        currency:       currency || 'USD',
        status:         status || 'open',
        description:    description?.trim() || null,
        periodStart:    periodStart ? new Date(periodStart) : null,
        periodEnd:      periodEnd ? new Date(periodEnd) : null,
        dueDate:        dueDate ? new Date(dueDate) : null,
      },
    })

    return { invoice: serializeInvoice(row) }
  })

  app.patch('/api/vendor/invoices/:id', { preHandler: requirePlatformOwner }, async (request, reply) => {
    const existing = await app.prisma.invoice.findUnique({
      where: { id: request.params.id },
    })
    if (!existing) return reply.code(404).send({ error: 'Invoice not found' })

    const { status, description, dueDate, paidAt } = request.body ?? {}
    const data = {}
    if (status != null) data.status = status
    if (description !== undefined) data.description = description?.trim() || null
    if (dueDate !== undefined) data.dueDate = dueDate ? new Date(dueDate) : null
    if (paidAt !== undefined) data.paidAt = paidAt ? new Date(paidAt) : null

    const updated = await app.prisma.invoice.update({
      where: { id: existing.id },
      data,
    })

    return { invoice: serializeInvoice(updated) }
  })

  app.delete('/api/vendor/organizations/:orgId', { preHandler: requirePlatformOwner }, async (request, reply) => {
    const { confirmName } = request.body ?? {}
    const result = await deleteOrganization(app.prisma, request.params.orgId, {
      confirmName,
      actorOrganizationId: request.organizationId,
    })

    if (!result.ok) {
      return reply.code(result.status).send({
        error: result.error,
        code: result.code,
      })
    }

    for (const surveyId of result.surveyIds) {
      app.cache.invalidateSurvey(surveyId, result.deleted.organizationId)
    }
    for (const userId of result.userIds) {
      app.cache.invalidateUser(userId)
    }
    app.cache.invalidateOrg(result.deleted.organizationId)

    await appendAudit(app.prisma, {
      organizationId: result.deleted.organizationId,
      actorId: request.auth.userId,
      action: 'organization.delete',
      targetEntity: 'Organization',
      targetId: result.deleted.organizationId,
    })

    return { ok: true, deleted: result.deleted }
  })
}
