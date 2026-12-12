/**
 * Issue a one-time token and email its link — the only place that pairs
 * token creation with an outgoing message, so every flow behaves the same.
 *
 * If outbound mail fails after the token row is created, pending tokens for
 * that type + email are voided so clients never see a link with no mail (or
 * the inverse: a pending invite with no delivered message).
 */
import {
  AUTH_TOKEN_TTL_MS,
  AUTH_TOKEN_TYPES,
  issueAuthToken,
  voidPendingTokens,
} from './authTokens.js'
import { ROLES } from './roles.js'
import {
  authLink,
  accessRequestEmail,
  billingRequestEmail,
  trialExpiredEmail,
  inviteEmail,
  resetPasswordEmail,
  verifyEmail,
} from '../email/authEmails.js'
import { catalogPlan } from '../../../../shared/billing/planCatalog.js'

const HOUR_MS = 60 * 60 * 1000

function displayName(user) {
  return user.name || user.username || user.email
}

async function issueTokenAndSendMail(app, tokenArgs, sendMail) {
  const issued = await issueAuthToken(app.prisma, tokenArgs)
  try {
    await sendMail(issued.rawToken)
  } catch (err) {
    await voidPendingTokens(app.prisma, tokenArgs.type, tokenArgs.email)
    throw err
  }
  return issued
}

export async function sendVerificationEmail(app, user) {
  await issueTokenAndSendMail(
    app,
    {
      type: AUTH_TOKEN_TYPES.EMAIL_VERIFY,
      email: user.email,
      userId: user.id,
      organizationId: user.organizationId,
    },
    (rawToken) => app.mailer.send({
      to: user.email,
      ...verifyEmail({
        appUrl: app.config.appUrl,
        token: rawToken,
        name: displayName(user),
        expiresInHours: AUTH_TOKEN_TTL_MS[AUTH_TOKEN_TYPES.EMAIL_VERIFY] / HOUR_MS,
      }),
    }),
  )
}

export async function sendPasswordResetEmail(app, user) {
  await issueTokenAndSendMail(
    app,
    {
      type: AUTH_TOKEN_TYPES.PASSWORD_RESET,
      email: user.email,
      userId: user.id,
      organizationId: user.organizationId,
    },
    (rawToken) => app.mailer.send({
      to: user.email,
      ...resetPasswordEmail({
        appUrl: app.config.appUrl,
        token: rawToken,
        name: displayName(user),
        expiresInMinutes: AUTH_TOKEN_TTL_MS[AUTH_TOKEN_TYPES.PASSWORD_RESET] / 60_000,
      }),
    }),
  )
}

export async function sendInviteEmail(app, {
  email, role, organization, invitedBy, canUseBuilder = true, canUsePanel = false,
}) {
  const { row, rawToken } = await issueTokenAndSendMail(
    app,
    {
      type: AUTH_TOKEN_TYPES.INVITE,
      email,
      role,
      canUseBuilder,
      canUsePanel,
      organizationId: organization.id,
      invitedById: invitedBy.id,
    },
    (token) => app.mailer.send({
      to: email,
      ...inviteEmail({
        appUrl: app.config.appUrl,
        token,
        organizationName: organization.name,
        inviterName: displayName(invitedBy),
        expiresInDays: AUTH_TOKEN_TTL_MS[AUTH_TOKEN_TYPES.INVITE] / (24 * HOUR_MS),
      }),
    }),
  )
  const acceptUrl = app.config.emailTransport === 'log' && !app.config.isDev
    ? authLink(app.config.appUrl, 'accept-invite', rawToken)
    : null
  return { row, acceptUrl }
}

async function notifyPlatformOwners(app, payload) {
  const owners = await app.prisma.user.findMany({
    where: { role: ROLES.PLATFORM_OWNER },
    select: { email: true },
  })
  if (!owners.length) return { sent: 0 }

  await Promise.all(owners.map((owner) => app.mailer.send({
    to: owner.email,
    ...payload,
  })))
  return { sent: owners.length }
}

/**
 * Email every platform owner about a pending signup access request.
 * Includes the same fields the requester submitted (never the password).
 */
export async function notifyPlatformOwnersOfAccessRequest(app, {
  organizationName,
  requesterName,
  requesterEmail,
  organizationWebsite = null,
  intendedPlanId = null,
  requestedAt = null,
}) {
  const plan = intendedPlanId ? catalogPlan(intendedPlanId) : null
  return notifyPlatformOwners(app, accessRequestEmail({
    appUrl: app.config.appUrl,
    organizationName,
    requesterName,
    requesterEmail,
    organizationWebsite,
    intendedPlanName: plan?.name || null,
    requestedAt,
  }))
}

/**
 * Email every platform owner about a plan change or cancel request.
 * Billing remains offline — owners update the org subscription after follow-up.
 */
export async function notifyPlatformOwnersOfBillingRequest(app, {
  organizationName,
  requesterName,
  requesterEmail,
  currentPlanName = null,
  requestType,
  targetPlanId = null,
  note = null,
  requestedAt = null,
}) {
  const targetPlan = targetPlanId ? catalogPlan(targetPlanId) : null
  return notifyPlatformOwners(app, billingRequestEmail({
    appUrl: app.config.appUrl,
    organizationName,
    requesterName,
    requesterEmail,
    currentPlanName,
    requestType,
    targetPlanName: targetPlan?.name || null,
    note,
    requestedAt,
  }))
}

/** Email every platform owner when an org's free trial has ended. */
export async function notifyPlatformOwnersOfTrialExpired(app, {
  organizationName,
  contactName = null,
  contactEmail = null,
  planName = null,
  periodEnd = null,
  notifiedAt = null,
}) {
  return notifyPlatformOwners(app, trialExpiredEmail({
    appUrl: app.config.appUrl,
    organizationName,
    contactName,
    contactEmail,
    planName,
    periodEnd,
    notifiedAt,
  }))
}
