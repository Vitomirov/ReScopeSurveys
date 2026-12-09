/**
 * Automated export dispatch cancel (mocked store).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cancelAutoExportDispatch } from '../../../../server/src/lib/exports/autoExportDispatch.js'

function makeStore() {
  const rows = new Map()
  return {
    rows,
    prisma: {
      surveyExportDispatch: {
        deleteMany: async ({ where }) => {
          const had = rows.has(where.surveyId)
          rows.delete(where.surveyId)
          return { count: had ? 1 : 0 }
        },
      },
    },
    redis: {
      isOpen: true,
      zRem: async () => {},
    },
  }
}

test('manual export cancel removes pending cycle', async () => {
  const store = makeStore()
  store.rows.set('survey-1', {
    surveyId: 'survey-1',
    organizationId: 'org-1',
    cycleStartedAt: new Date(),
    lastEventAt: new Date(),
    scheduledDueAt: new Date(),
  })
  const app = {
    prisma: store.prisma,
    redis: store.redis,
    log: {},
  }
  await cancelAutoExportDispatch(app, 'survey-1')
  assert.equal(store.rows.has('survey-1'), false)
})