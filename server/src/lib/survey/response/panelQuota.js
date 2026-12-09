/**
 * Max-completes quota for panel surveys (count uses surveyId + status index).
 */
import {
  parseMaxCompletes,
  validatePanelRedirectUrl,
} from '../../../../../shared/panel/panelRedirect.js'

export function isMaxCompletesEnabled(settings) {
  const max = parseMaxCompletes(settings?.maxCompletes)
  return max != null && !Number.isNaN(max)
}

export function hasQuotaFullRedirect(settings) {
  const v = validatePanelRedirectUrl(settings?.quotaFullRedirectUrl)
  return Boolean(v.ok && v.value)
}

export async function countCompleteResponses(prisma, surveyId) {
  return prisma.response.count({
    where: { surveyId, status: 'complete' },
  })
}

/** True when cap is on, quota URL valid, and complete count >= max. */
export async function isSurveyQuotaFull(prisma, surveyId, settings) {
  const max = parseMaxCompletes(settings?.maxCompletes)
  if (max == null || Number.isNaN(max)) return false
  if (!hasQuotaFullRedirect(settings)) return false
  const count = await countCompleteResponses(prisma, surveyId)
  return count >= max
}

/**
 * Inside a transaction: allow upsert to complete only if under cap.
 * @returns {true|'quotaFull'}
 */
export async function assertCompleteWithinQuota(tx, { surveyId, responseId, settings }) {
  const max = parseMaxCompletes(settings?.maxCompletes)
  if (max == null || Number.isNaN(max)) return true
  const count = await tx.response.count({
    where: {
      surveyId,
      status: 'complete',
      id: { not: responseId },
    },
  })
  if (count >= max) return 'quotaFull'
  return true
}