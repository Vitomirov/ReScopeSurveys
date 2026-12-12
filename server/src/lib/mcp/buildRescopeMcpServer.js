/**
 * Builds a per-request Rescope MCP server with create_preview_survey.
 * Schema mirrors import schemaVersion 1 (Tier A ∪ Tier B + logic + survey settings).
 */
import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { createSurveyFromIntegration } from '../survey/import/createFromIntegration.js'
import {
  TIER_A_FULL,
  TIER_B_PARTIAL,
} from '../../../../shared/surveyImport/questionTiers.js'
import { IMPORT_TYPE_REFERENCE } from '../../../../shared/surveyImport/importTypeCatalog.js'
import { DEFAULT_IMPORT_FINGERPRINT_SIGNALS } from '../../../../shared/surveyImport/workbookSettings.js'

const codeRegex = /^[A-Za-z][A-Za-z0-9_]{0,63}$/

/** Question-only keys (page_break / text_block use itemType). */
export const MCP_QUESTION_TYPE_KEYS = [...new Set([...TIER_A_FULL, ...TIER_B_PARTIAL])]
  .filter((t) => t !== 'page_break' && t !== 'text_block')
  .sort()

const TYPE_LABEL_LINES = IMPORT_TYPE_REFERENCE
  .filter((row) => MCP_QUESTION_TYPE_KEYS.includes(row.questionType))
  .map((row) => `  - ${row.questionType} (${row.label}, tier ${row.tier})`)
  .join('\n')

const optionSchema = z.object({
  code: z.string().regex(codeRegex).describe('Stable option code, e.g. Q1_O1'),
  text: z.string().min(1).describe('Option / list / image-choice label'),
  terminates: z.boolean().optional().describe(
    'True = instant screen-out when this option is selected (choice types)',
  ),
  isExclusive: z.boolean().optional().describe(
    'Multi-select / image multi: "none of the above" exclusive option',
  ),
})

const matrixLabelSchema = z.object({
  text: z.string().min(1).describe('Row or column label'),
  code: z.string().regex(codeRegex).optional().describe('Stable code for logic refs, e.g. Q8_R1'),
})

const semanticPairSchema = z.object({
  leftLabel: z.string().min(1),
  rightLabel: z.string().min(1),
  code: z.string().regex(codeRegex).optional(),
})

const ruleSchema = z.object({
  optionCodes: z.array(z.string().regex(codeRegex)).optional().describe(
    'Choice option codes this rule matches',
  ),
  matchMode: z.enum(['any', 'all']).optional().describe('Default any'),
  targetPageCode: z.string().optional().describe(
    'Branch only: later page_break code or __start__',
  ),
  note: z.string().optional().describe('Optional cause / builder label'),
  ruleType: z.enum(['choice', 'text', 'matrix', 'date', 'slider']).optional().describe(
    'Coerced from question type when omitted',
  ),
  textOperator: z.string().optional(),
  textValue: z.string().optional(),
  textValue2: z.string().optional(),
  matrixRowCode: z.string().optional(),
  matrixColumnCodes: z.array(z.string()).optional(),
})

const fingerprintSignalsSchema = z.object({
  ip: z.boolean().optional(),
  browser: z.boolean().optional(),
  os: z.boolean().optional(),
  deviceType: z.boolean().optional(),
  screen: z.boolean().optional(),
  timezone: z.boolean().optional(),
  language: z.boolean().optional(),
  hardware: z.boolean().optional(),
  connection: z.boolean().optional(),
  canvas: z.boolean().optional(),
  webgl: z.boolean().optional(),
  cookies: z.boolean().optional(),
  doNotTrack: z.boolean().optional(),
  userAgent: z.boolean().optional(),
}).optional()

const settingsSchema = z.object({
  onePerPage: z.boolean().optional().describe(
    'Insert page breaks between questions (default true on create)',
  ),
  disableBackButton: z.boolean().optional().describe('Typical true on screeners'),
  showProgressBar: z.boolean().optional().describe('Progress bar on/off (default true)'),
  fingerprinting: z.object({
    enabled: z.boolean().describe('Enable device fingerprinting'),
    signals: fingerprintSignalsSchema.describe(
      'Optional signal overrides; omit to use Rescope import defaults',
    ),
  }).optional(),
  navigationLockAllPages: z.object({
    enabled: z.boolean(),
    seconds: z.number().int().positive().describe('Force-stay dwell seconds on every page'),
  }).optional().describe('Survey-wide force-stay; leave off unless brief requires'),
  completeTitle: z.string().optional(),
  terminateTitle: z.string().optional(),
  terminateMessage: z.string().optional(),
  closedTitle: z.string().optional(),
  closedMessage: z.string().optional(),
  redirectTitle: z.string().optional(),
  redirectMessage: z.string().optional(),
  completeRedirectUrl: z.string().optional().describe('HTTP(S) URL after complete; invitation query params appended'),
  terminateRedirectUrl: z.string().optional().describe('HTTP(S) URL after screen-out; invitation query params appended'),
  quotaFullRedirectUrl: z.string().optional().describe('HTTP(S) URL when max completes reached'),
  maxCompletes: z.number().int().positive().optional().describe('Cap complete responses; 0/omit = off'),
}).optional().describe('Survey settings (back button, fingerprint, progress, force-stay, screen copy)')

const itemSchema = z.object({
  code: z.string().regex(codeRegex).describe('Stable item code, e.g. Q1 or PB1'),
  itemType: z.enum(['question', 'page_break', 'text_block', 'group', 'termination_block'])
    .describe('question | page_break | text_block (group / termination_block stubs OK)'),
  questionType: z.enum(/** @type {[string, ...string[]]} */ (MCP_QUESTION_TYPE_KEYS)).optional()
    .describe('Required for itemType=question — Tier A ∪ Tier B builder keys'),
  text: z.string().optional().describe('Question stem'),
  required: z.boolean().optional(),
  multiline: z.boolean().optional().describe('open_text: true for long text'),
  randomizeOptions: z.boolean().optional(),
  options: z.array(optionSchema).optional().describe(
    'Choice answers or list labels (ranking, constant_sum, maxdiff, textbox_list, card_sort, image choice)',
  ),
  title: z.string().optional().describe('text_block title'),
  content: z.string().optional().describe('text_block body'),
  navigationLockSeconds: z.number().int().positive().optional().describe(
    'On page_break only — per-page force-stay dwell seconds',
  ),
  terminationLogic: z.enum(['if_any', 'if_none']).optional().describe(
    'if_none = screen out when NONE of the rule options match (combo qualify)',
  ),
  branchLogic: z.enum(['if_any', 'if_none']).optional(),
  branchNoneTargetCode: z.string().optional().describe(
    'When branchLogic is if_none: page_break code or __start__',
  ),
  terminationRules: z.array(ruleSchema).optional(),
  branchRules: z.array(ruleSchema).optional().describe(
    'Skip-to-page: set targetPageCode to a later page_break code',
  ),
  matrixRows: z.array(matrixLabelSchema).optional(),
  matrixColumns: z.array(matrixLabelSchema).optional(),
  matrixLeftColumns: z.array(matrixLabelSchema).optional(),
  matrixRightColumns: z.array(matrixLabelSchema).optional(),
  bipolarMeta: z.object({
    leftLabel: z.string().optional(),
    rightLabel: z.string().optional(),
    centerLabel: z.string().optional(),
    showCenter: z.boolean().optional(),
    leftSelectType: z.enum(['single', 'multi']).optional(),
    rightSelectType: z.enum(['single', 'multi']).optional(),
  }).optional(),
  semanticPairs: z.array(semanticPairSchema).optional(),
  typeConfig: z.record(z.unknown()).optional().describe(
    'slider/nps/star_rating/date fields: scaleMin, scaleMax, scaleStep, minLabel, maxLabel, instruction, showScore, stars, allowHalf, ratingIcon, dateFormat, minDate, maxDate',
  ),
  cascadeRows: z.array(z.object({
    l1: z.string().min(1),
    l2: z.string().optional(),
    l3: z.string().optional(),
  })).optional(),
  cascadeLevelLabels: z.tuple([z.string(), z.string(), z.string()]).optional(),
})

export const createPreviewInputSchema = {
  title: z.string().min(1).describe('Survey title shown in Rescope'),
  items: z.array(itemSchema).min(1).describe('Ordered survey items (schemaVersion 1)'),
  externalId: z.string().max(200).optional().describe(
    'Idempotency key; repeating the same id returns the same surveyId',
  ),
  surveyCode: z.string().optional().describe('Optional short survey code'),
  description: z.string().optional(),
  internalName: z.string().optional(),
  clientName: z.string().optional(),
  topicName: z.string().optional(),
  surveyTypeName: z.string().optional(),
  showCoverPage: z.boolean().optional().describe('Default true'),
  startButtonText: z.string().optional(),
  settings: settingsSchema,
}

const TOOL_DESCRIPTION = `Create a Rescope survey in pending_review (preview) from a screening or research brief.

Convert the freeform brief into Rescope import schemaVersion 1 and call this tool.
Always pending_review — never Live. Human QA in the Builder is required.
Use stable codes (Q1, Q1_O1, PB1) — not database UUIDs.

## Question types (Tier A ∪ Tier B)
itemType "question" + one of:
${TYPE_LABEL_LINES}
Also: itemType page_break | text_block (and stub group | termination_block).
Image choice: labels via options[]; image binaries stay builder-only.

Structure tips:
- Choice (single_select, multi_select, dropdown): options[] required.
- List types (ranking, constant_sum, maxdiff, textbox_list, card_sort): options[] = item labels.
- matrix: matrixRows + matrixColumns. bipolar_matrix: rows + matrixLeftColumns/matrixRightColumns + optional bipolarMeta.
- semantic_diff: semanticPairs[{leftLabel,rightLabel}]. cascade: cascadeRows[{l1,l2?,l3?}].
- slider / nps / star_rating / date: typeConfig as needed.

## Logic
- Hard single-choice screen-out → options[].terminates: true.
- Multi-select "must have any of X" → terminationLogic: "if_none" + terminationRules with those optionCodes (matchMode any).
- Skip-to-page → branchLogic + branchRules with targetPageCode = a later page_break code (or __start__). Only add branches the brief requires.
- Do not put terminates:true on options when the rule is "lacks any of X" — use terminationLogic instead.
- Choice/matrix/text/date/slider rules only on supported types; other types warn LOGIC_UNSUPPORTED.

## Survey settings (settings{})
Screener defaults when the brief is a screener:
- onePerPage: true, disableBackButton: true, fingerprinting: { enabled: true }, showProgressBar: true
- Leave navigationLockAllPages / navigationLockSeconds blank unless the brief requires force-stay.
Also available: completeTitle, terminateTitle, terminateMessage, closedTitle, closedMessage, redirectTitle, redirectMessage, completeRedirectUrl, terminateRedirectUrl; showCoverPage / startButtonText on the survey.

Returns surveyId, status pending_review, builderUrl, warnings.`

/**
 * Pure mapper: MCP tool args → import schemaVersion 1 payload.
 * @param {Record<string, unknown>} args
 */
export function buildCreatePreviewPayload(args) {
  const settingsIn = args.settings && typeof args.settings === 'object'
    ? { ...args.settings }
    : undefined

  if (settingsIn?.fingerprinting?.enabled === true && !settingsIn.fingerprinting.signals) {
    settingsIn.fingerprinting = {
      ...settingsIn.fingerprinting,
      signals: { ...DEFAULT_IMPORT_FINGERPRINT_SIGNALS },
    }
  }

  /** @type {Record<string, unknown>} */
  const survey = {
    title: args.title,
    surveyCode: args.surveyCode,
    description: args.description,
    internalName: args.internalName,
    clientName: args.clientName,
    topicName: args.topicName,
    surveyTypeName: args.surveyTypeName,
    status: 'pending_review',
  }
  if (args.showCoverPage !== undefined) survey.showCoverPage = args.showCoverPage
  if (args.startButtonText !== undefined) survey.startButtonText = args.startButtonText
  if (settingsIn && Object.keys(settingsIn).length) survey.settings = settingsIn

  return {
    schemaVersion: 1,
    externalId: args.externalId,
    survey,
    items: args.items,
  }
}

/**
 * @param {{
 *   prisma: import('@prisma/client').PrismaClient,
 *   organizationId: string,
 *   createdById: string | null,
 *   appUrl: string,
 *   cache?: unknown,
 * }} ctx
 */
export function buildRescopeMcpServer(ctx) {
  const server = new McpServer({
    name: 'rescope',
    version: '1.0.0',
  })

  server.registerTool(
    'create_preview_survey',
    {
      description: TOOL_DESCRIPTION,
      inputSchema: createPreviewInputSchema,
    },
    async (args) => {
      const payload = buildCreatePreviewPayload(args)

      const result = await createSurveyFromIntegration(
        ctx.prisma,
        {
          organizationId: ctx.organizationId,
          createdById: ctx.createdById,
        },
        payload,
        { source: 'mcp', cache: ctx.cache },
      )

      if (!result.ok) {
        const detail = result.errors?.length
          ? JSON.stringify(result.errors, null, 2)
          : (result.error || 'Import failed')
        return {
          isError: true,
          content: [{
            type: 'text',
            text: `Failed to create preview survey (${result.httpStatus || 422}):\n${detail}`,
          }],
        }
      }

      const builderUrl = `${String(ctx.appUrl).replace(/\/+$/, '')}/#/builder/${result.surveyId}`
      const body = {
        ok: true,
        surveyId: result.surveyId,
        status: result.status || 'pending_review',
        builderUrl,
        revision: result.revision,
        warnings: result.warnings || [],
        idempotent: Boolean(result.idempotent),
      }

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(body, null, 2),
        }],
      }
    },
  )

  return server
}
