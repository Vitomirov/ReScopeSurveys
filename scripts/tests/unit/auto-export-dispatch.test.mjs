/**
 * Automated export dispatch presets and scheduling math.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTO_EXPORT_PRESETS,
  computeScheduledDueAt,
  filterRecipientUserIds,
  normalizeAutoExport,
  resolveAutoExportRecipientUserIds,
  shouldDispatchExport,
  toStoredAutoExport,
} from '../../../shared/exports/autoExport.js'
import { formatCollectionWindow } from '../../../shared/exports/exportTimeZone.js'
import { exportDigestEmail } from '../../../server/src/lib/email/exportEmails.js'
import { cancelAutoExportDispatch } from '../../../server/src/lib/exports/autoExportDispatch.js'

const min = (n) => n * 60_000

test('normalizeAutoExport defaults off with smart preset', () => {
  const n = normalizeAutoExport(undefined)
  assert.equal(n.enabled, false)
  assert.equal(n.preset, 'smart')
  assert.equal(n.quietMinutes, AUTO_EXPORT_PRESETS.smart.quietMinutes)
})

test('normalizeAutoExport instant preset', () => {
  const n = normalizeAutoExport({ enabled: true, preset: 'instant' })
  assert.equal(n.quietMs, 0)
  assert.equal(n.maxWaitMs, 0)
})

test('normalizeAutoExport preserves delivery filters', () => {
  const n = normalizeAutoExport({
    enabled: true,
    preset: 'smart',
    statuses: ['complete', 'invalid'],
    dateFrom: '2026-08-01',
    dateTo: 'bad',
  })
  assert.deepEqual(n.statuses, ['complete'])
  assert.equal(n.dateFrom, '2026-08-01')
  assert.equal(n.dateTo, '')
})

test('normalizeAutoExport dedupes recipientUserIds', () => {
  const n = normalizeAutoExport({
    recipientUserIds: ['u1', 'u1', ' u2 ', 3, ''],
  })
  assert.deepEqual(n.recipientUserIds, ['u1', 'u2'])
})

test('resolveAutoExportRecipientUserIds falls back to creator', () => {
  const n = normalizeAutoExport({})
  assert.deepEqual(resolveAutoExportRecipientUserIds(n, { creatorUserId: 'c1' }), ['c1'])
  assert.deepEqual(
    resolveAutoExportRecipientUserIds(
      normalizeAutoExport({ recipientUserIds: ['a', 'b'] }),
      { creatorUserId: 'c1' },
    ),
    ['a', 'b'],
  )
})

test('filterRecipientUserIds keeps allowed only', () => {
  const allowed = new Set(['a', 'c'])
  assert.deepEqual(filterRecipientUserIds(['a', 'b', 'c', 'a'], allowed), ['a', 'c'])
})

test('toStoredAutoExport persists recipientUserIds when set', () => {
  const stored = toStoredAutoExport(normalizeAutoExport({
    enabled: true,
    preset: 'smart',
    recipientUserIds: ['u1'],
  }))
  assert.deepEqual(stored.recipientUserIds, ['u1'])
  const empty = toStoredAutoExport(normalizeAutoExport({ enabled: true, preset: 'smart' }))
  assert.equal(empty.recipientUserIds, undefined)
})

test('toStoredAutoExport omits custom timing unless preset is custom', () => {
  const smart = toStoredAutoExport(normalizeAutoExport({ enabled: true, preset: 'smart' }))
  assert.equal(smart.quietMinutes, undefined)
  const custom = toStoredAutoExport(normalizeAutoExport({
    enabled: true,
    preset: 'custom',
    quietMinutes: 10,
    maxWaitMinutes: 90,
  }))
  assert.equal(custom.quietMinutes, 10)
  assert.equal(custom.maxWaitMinutes, 90)
})

test('scenario 1: low traffic dispatches after quiet window', () => {
  const anchor = new Date('2026-08-01T10:00:00.000Z')
  const last = new Date('2026-08-01T10:00:00.000Z')
  const quietMs = min(15)
  const maxWaitMs = min(60)
  const due = computeScheduledDueAt({ cycleStartedAt: anchor, lastEventAt: last, quietMs, maxWaitMs })
  assert.equal(due.toISOString(), '2026-08-01T10:15:00.000Z')
  assert.equal(shouldDispatchExport({
    cycleStartedAt: anchor,
    lastEventAt: last,
    quietMs,
    maxWaitMs,
    now: new Date('2026-08-01T10:15:00.000Z'),
  }), true)
  assert.equal(shouldDispatchExport({
    cycleStartedAt: anchor,
    lastEventAt: last,
    quietMs,
    maxWaitMs,
    now: new Date('2026-08-01T10:14:00.000Z'),
  }), false)
})

test('scenario 2: burst resets debounce until wave ends', () => {
  const anchor = new Date('2026-08-01T14:00:00.000Z')
  const lastAfterBurst = new Date('2026-08-01T14:35:00.000Z')
  const quietMs = min(15)
  const maxWaitMs = min(60)
  const due = computeScheduledDueAt({
    cycleStartedAt: anchor,
    lastEventAt: lastAfterBurst,
    quietMs,
    maxWaitMs,
  })
  assert.equal(due.toISOString(), '2026-08-01T14:50:00.000Z')
})

test('scenario 3: continuous traffic hits max-wait cap', () => {
  const anchor = new Date('2026-08-01T09:00:00.000Z')
  const last = new Date('2026-08-01T09:58:00.000Z')
  const quietMs = min(15)
  const maxWaitMs = min(60)
  const due = computeScheduledDueAt({ cycleStartedAt: anchor, lastEventAt: last, quietMs, maxWaitMs })
  assert.equal(due.toISOString(), '2026-08-01T10:00:00.000Z')
  assert.equal(shouldDispatchExport({
    cycleStartedAt: anchor,
    lastEventAt: last,
    quietMs,
    maxWaitMs,
    now: new Date('2026-08-01T10:00:00.000Z'),
  }), true)
})

test('formatCollectionWindow uses IANA zone not server local time', () => {
  const line = formatCollectionWindow(
    '2026-08-01T14:00:00.000Z',
    '2026-08-01T14:35:00.000Z',
    'Europe/Belgrade',
  )
  assert.match(line, /\(Europe\/Belgrade\)$/)
  assert.match(line, /Collected/)
  assert.doesNotMatch(line, /14:00.*14:35/) // UTC wall clock, not Belgrade CEST
})

test('exportDigestEmail uses ReScope subject and collection window', () => {
  const mail = exportDigestEmail({
    appUrl: 'https://app.example.com',
    surveyId: 's1',
    exportId: 'e1',
    surveyTitle: 'Demo',
    newCount: 5,
    callerName: 'Alex',
    totalResponses: 120,
    collectionFrom: '2026-08-01T14:00:00.000Z',
    collectionTo: '2026-08-01T14:35:00.000Z',
    exportTimeZone: 'Europe/Belgrade',
    automated: true,
  })
  assert.match(mail.subject, /^\[ReScope\] 5 new responses — Demo$/)
  assert.match(mail.text, /Collected/)
  assert.match(mail.text, /Total responses to date: 120/)
  assert.match(mail.text, /export=1/)
})

test('cancelAutoExportDispatch clears redis and db', async () => {
  const deleted = []
  const zrem = []
  const app = {
    redis: {
      isOpen: true,
      zRem: async (key, id) => { zrem.push([key, id]) },
    },
    prisma: {
      surveyExportDispatch: {
        deleteMany: async ({ where }) => {
          deleted.push(where)
          return { count: 1 }
        },
      },
    },
  }
  await cancelAutoExportDispatch(app, 'survey-1')
  assert.deepEqual(deleted, [{ surveyId: 'survey-1' }])
  assert.deepEqual(zrem, [['rescope:export-dispatch-due', 'survey-1']])
})