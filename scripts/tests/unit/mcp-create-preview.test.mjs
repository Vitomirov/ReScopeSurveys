/**
 * Integration create helper used by webhook + MCP.
 * Run: node --test scripts/tests/unit/mcp-create-preview.test.mjs
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createSurveyFromIntegration } from '../../../server/src/lib/survey/import/createFromIntegration.js'
import {
  MCP_QUESTION_TYPE_KEYS,
  buildCreatePreviewPayload,
} from '../../../server/src/lib/mcp/buildRescopeMcpServer.js'
import { DEFAULT_IMPORT_FINGERPRINT_SIGNALS } from '../../../shared/surveyImport/workbookSettings.js'

const EXPECTED_BUILDER_TYPES = [
  'single_select',
  'multi_select',
  'dropdown',
  'open_text',
  'date',
  'phone',
  'matrix',
  'bipolar_matrix',
  'maxdiff',
  'card_sort',
  'constant_sum',
  'slider',
  'nps',
  'star_rating',
  'ranking',
  'textbox_list',
  'semantic_diff',
  'cascade',
  'image_choice_single',
  'image_choice_multi',
]

test('createSurveyFromIntegration returns 422 for invalid payload', async () => {
  const result = await createSurveyFromIntegration(
    { surveyImport: { findFirst: async () => null, create: async () => ({}) } },
    { organizationId: 'org-1', createdById: 'user-1' },
    {
      schemaVersion: 99,
      survey: { title: 'X' },
      items: [{ code: 'Q1', itemType: 'question', questionType: 'open_text', text: 'Hi' }],
    },
    { source: 'mcp' },
  )
  assert.equal(result.ok, false)
  assert.equal(result.httpStatus, 422)
  assert.ok(result.errors?.length)
})

test('createSurveyFromIntegration idempotent hit returns prior surveyId', async () => {
  const priorId = '22222222-2222-4222-8222-222222222222'
  const prisma = {
    surveyImport: {
      findFirst: async () => ({ surveyId: priorId }),
      create: async () => {
        throw new Error('should not create')
      },
    },
  }
  const result = await createSurveyFromIntegration(
    prisma,
    { organizationId: 'org-1', createdById: 'user-1' },
    {
      schemaVersion: 1,
      externalId: 'mcp-idem-1',
      survey: { title: 'Screen' },
      items: [{
        code: 'Q1',
        itemType: 'question',
        questionType: 'open_text',
        text: 'Comments?',
      }],
    },
    { source: 'mcp' },
  )
  assert.equal(result.ok, true)
  assert.equal(result.idempotent, true)
  assert.equal(result.surveyId, priorId)
  assert.equal(result.status, 'pending_review')
  assert.equal(result.httpStatus, 200)
})

test('externalIdFallback used when body omits externalId', async () => {
  const priorId = '44444444-4444-4444-8444-444444444444'
  let seenExternalId = null
  const prisma = {
    surveyImport: {
      findFirst: async ({ where }) => {
        seenExternalId = where.externalId
        return { surveyId: priorId }
      },
      create: async () => ({}),
    },
  }
  const result = await createSurveyFromIntegration(
    prisma,
    { organizationId: 'org-1', createdById: 'user-1' },
    {
      schemaVersion: 1,
      survey: { title: 'Screen' },
      items: [{
        code: 'Q1',
        itemType: 'question',
        questionType: 'open_text',
        text: 'Comments?',
      }],
    },
    { source: 'webhook', externalIdFallback: 'header-idem-99' },
  )
  assert.equal(seenExternalId, 'header-idem-99')
  assert.equal(result.surveyId, priorId)
  assert.equal(result.idempotent, true)
})

test('MCP_QUESTION_TYPE_KEYS includes all 20 builder SURVEY STATS types', () => {
  assert.equal(MCP_QUESTION_TYPE_KEYS.length, 20)
  for (const key of EXPECTED_BUILDER_TYPES) {
    assert.ok(MCP_QUESTION_TYPE_KEYS.includes(key), `missing ${key}`)
  }
  assert.ok(!MCP_QUESTION_TYPE_KEYS.includes('page_break'))
  assert.ok(!MCP_QUESTION_TYPE_KEYS.includes('text_block'))
})

test('buildCreatePreviewPayload maps screener settings, terminate, and branch logic', () => {
  const payload = buildCreatePreviewPayload({
    title: 'Coffee screener',
    externalId: 'mcp-screen-1',
    showCoverPage: false,
    startButtonText: 'Begin',
    settings: {
      onePerPage: true,
      disableBackButton: true,
      showProgressBar: true,
      fingerprinting: { enabled: true },
      navigationLockAllPages: { enabled: true, seconds: 8 },
      terminateTitle: 'Not qualified',
      terminateMessage: 'Thank you',
    },
    items: [
      {
        code: 'Q1',
        itemType: 'question',
        questionType: 'multi_select',
        text: 'Which coffee methods do you use?',
        terminationLogic: 'if_none',
        terminationRules: [{
          optionCodes: ['Q1_O1', 'Q1_O2'],
          matchMode: 'any',
        }],
        options: [
          { code: 'Q1_O1', text: 'Espresso' },
          { code: 'Q1_O2', text: 'Filter' },
          { code: 'Q1_O3', text: 'None', isExclusive: true },
        ],
      },
      {
        code: 'Q2',
        itemType: 'question',
        questionType: 'single_select',
        text: 'Age band',
        branchLogic: 'if_any',
        branchRules: [{
          optionCodes: ['Q2_O1'],
          targetPageCode: 'PB2',
          matchMode: 'any',
        }],
        options: [
          { code: 'Q2_O1', text: 'Under 18', terminates: true },
          { code: 'Q2_O2', text: '18+' },
        ],
      },
      {
        code: 'PB2',
        itemType: 'page_break',
        navigationLockSeconds: 5,
      },
    ],
  })

  assert.equal(payload.schemaVersion, 1)
  assert.equal(payload.externalId, 'mcp-screen-1')
  assert.equal(payload.survey.status, 'pending_review')
  assert.equal(payload.survey.showCoverPage, false)
  assert.equal(payload.survey.startButtonText, 'Begin')
  assert.equal(payload.survey.settings.onePerPage, true)
  assert.equal(payload.survey.settings.disableBackButton, true)
  assert.equal(payload.survey.settings.showProgressBar, true)
  assert.equal(payload.survey.settings.fingerprinting.enabled, true)
  assert.deepEqual(
    payload.survey.settings.fingerprinting.signals,
    DEFAULT_IMPORT_FINGERPRINT_SIGNALS,
  )
  assert.deepEqual(payload.survey.settings.navigationLockAllPages, {
    enabled: true,
    seconds: 8,
  })
  assert.equal(payload.survey.settings.terminateTitle, 'Not qualified')
  assert.equal(payload.items[0].terminationLogic, 'if_none')
  assert.equal(payload.items[0].terminationRules[0].optionCodes[0], 'Q1_O1')
  assert.equal(payload.items[1].branchRules[0].targetPageCode, 'PB2')
  assert.equal(payload.items[1].options[0].terminates, true)
  assert.equal(payload.items[2].navigationLockSeconds, 5)
})
