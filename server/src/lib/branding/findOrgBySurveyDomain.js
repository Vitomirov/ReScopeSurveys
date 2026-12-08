/**
 * Resolve an Enterprise org by verified custom survey domain (client.com).
 */
import { readEffectiveSurveyDomain } from '../platform/orgSettings.js'

/**
 * @returns {Promise<{ id: string, name: string, settings: object, planId: string } | null>}
 */
export async function findVerifiedOrgBySurveyDomain(prisma, clientDomain) {
  const domain = String(clientDomain || '').trim().toLowerCase()
  if (!domain) return null

  const rows = await prisma.organization.findMany({
    where: {
      subscription: { planId: 'enterprise' },
    },
    select: {
      id: true,
      name: true,
      settings: true,
      subscription: { select: { planId: true } },
    },
  })

  for (const row of rows) {
    const planId = row.subscription?.planId || 'starter'
    const effective = readEffectiveSurveyDomain(row.settings, planId)
    if (effective && effective === domain) {
      return {
        id: row.id,
        name: row.name,
        settings: row.settings,
        planId,
      }
    }
  }
  return null
}
