/**
 * Excel fidelity phases 0–7 (structure import).
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  EXCEL_SHEETS,
  EXCEL_IMPORT_NON_GOALS,
  MATRIX_AXES_ALL,
  PHASE1_LIST_TYPES,
  PHASE2_GRID_TYPES,
  PHASE3_CONFIG_TYPES,
  PHASE4_CASCADE_TYPES,
  PHASE6_IMAGE_TYPES,
} from '../../../shared/surveyImport/excelSheetContract.js'
import {
  IMPORT_PENDING_STATUS,
  TIER_A_FULL,
  TIER_B_PARTIAL,
} from '../../../shared/surveyImport/questionTiers.js'
import { IMPORT_TYPE_REFERENCE } from '../../../shared/surveyImport/importTypeCatalog.js'
import { mapCodesToIds } from '../../../server/src/lib/survey/import/mapCodes.js'
import { buildRuntimeItems } from '../../../server/src/lib/survey/import/buildItems.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const phase1Fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../fixtures/survey-import/phase1-list-types.json'), 'utf8'),
)
const phase2Fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../fixtures/survey-import/phase2-bipolar-semantic.json'), 'utf8'),
)
const phase3Fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../fixtures/survey-import/phase3-scale-config.json'), 'utf8'),
)
const phase4Fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../fixtures/survey-import/phase4-cascade.json'), 'utf8'),
)
const phase5Fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../fixtures/survey-import/phase5-logic-parity.json'), 'utf8'),
)
const phase6Fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../fixtures/survey-import/phase6-image-choice.json'), 'utf8'),
)

function buildFromFixture(fixture) {
  const { codeToId } = mapCodesToIds(fixture.items)
  const warnings = []
  const runtime = buildRuntimeItems(fixture.items, codeToId, { warnings })
  return { codeToId, warnings, runtime }
}

function runtimeByCode(fixture, code) {
  const { codeToId, warnings, runtime } = buildFromFixture(fixture)
  return { q: runtime.find(i => i.id === codeToId.get(code)), warnings }
}

// ── Phase 0 ─────────────────────────────────────────────────────────────────

test('Phase 0: sheet names and non-goals', () => {
  assert.deepEqual([...EXCEL_SHEETS.required], ['Survey', 'Items', 'Options'])
  assert.deepEqual([...EXCEL_SHEETS.optional], ['Logic', 'Matrix', 'Cascade'])
  assert.deepEqual([...EXCEL_SHEETS.planned], [])
  assert.equal(EXCEL_IMPORT_NON_GOALS.length, 5)
  assert.equal(IMPORT_PENDING_STATUS, 'pending_review')
  assert.ok(MATRIX_AXES_ALL.includes('left_col'))
  assert.ok(MATRIX_AXES_ALL.includes('pair'))
})

test('Phase 7: all catalog types are Tier A; B empty; phase groups cover structure types', () => {
  assert.equal(TIER_B_PARTIAL.size, 0)
  for (const row of IMPORT_TYPE_REFERENCE) {
    assert.equal(row.tier, 'A', row.questionType)
    assert.ok(TIER_A_FULL.has(row.questionType), row.questionType)
  }
  assert.equal(PHASE1_LIST_TYPES.length, 5)
  assert.equal(PHASE2_GRID_TYPES.length, 2)
  assert.equal(PHASE3_CONFIG_TYPES.length, 5)
  assert.deepEqual([...PHASE4_CASCADE_TYPES], ['cascade'])
  assert.equal(PHASE6_IMAGE_TYPES.length, 2)
})

// ── Phase 1 (list labels via Options) ───────────────────────────────────────

test('Phase 1: ranking Options → rankingConfig.items', () => {
  const { q, warnings } = runtimeByCode(phase1Fixture, 'R1')
  assert.deepEqual((q.rankingConfig?.items || []).map(x => x.text), ['Alpha', 'Beta', 'Gamma'])
  assert.ok(!q.importMeta?.partial)
  assert.ok(!warnings.some(w => w.code === 'PARTIAL_TYPE' && w.message.includes('R1')))
})

test('Phase 1: constant_sum Options → constantSumConfig.items', () => {
  const { q } = runtimeByCode(phase1Fixture, 'CS1')
  assert.deepEqual(
    (q.constantSumConfig?.items || []).map(x => x.label),
    ['Price', 'Quality', 'Service'],
  )
  assert.ok(!q.importMeta?.partial)
})

test('Phase 1: maxdiff Options → maxDiffConfig.items', () => {
  const { q } = runtimeByCode(phase1Fixture, 'MD1')
  assert.deepEqual(
    (q.maxDiffConfig?.items || []).map(x => x.text),
    ['Speed', 'Reliability', 'Cost', 'Support'],
  )
  assert.ok(!q.importMeta?.partial)
})

test('Phase 1: textbox_list Options → textboxListConfig.rows', () => {
  const { q } = runtimeByCode(phase1Fixture, 'TL1')
  assert.deepEqual((q.textboxListConfig?.rows || []).map(x => x.label), ['Brand A', 'Brand B'])
  assert.ok(!q.importMeta?.partial)
})

test('Phase 1: card_sort Options → cardSortConfig.cards', () => {
  const { q } = runtimeByCode(phase1Fixture, 'CARD1')
  assert.deepEqual(
    (q.cardSortConfig?.cards || []).map(x => x.text),
    ['Feature one', 'Feature two', 'Feature three'],
  )
  assert.ok(!q.importMeta?.partial)
})

test('Phase 1: list type without Options stays partial + LIST_OPTIONS', () => {
  const items = [
    { code: 'R9', itemType: 'question', questionType: 'ranking', text: 'Rank these' },
  ]
  const { codeToId } = mapCodesToIds(items)
  const warnings = []
  const runtime = buildRuntimeItems(items, codeToId, { warnings })
  const q = runtime.find(i => i.id === codeToId.get('R9'))
  assert.ok(q.importMeta?.partial)
  assert.ok(warnings.some(w => w.code === 'LIST_OPTIONS'))
  assert.ok(warnings.some(w => w.code === 'PARTIAL_TYPE'))
})

test('Phase 2: bipolar_matrix rows + left/right columns', () => {
  const { q } = runtimeByCode(phase2Fixture, 'BP1')
  assert.deepEqual(
    (q.bipolarConfig?.rows || []).map(x => x.text),
    ['The product is easy to use', 'The product is good value'],
  )
  assert.deepEqual(
    (q.bipolarConfig?.leftColumns || []).map(x => x.text),
    ['Strongly Disagree', 'Disagree'],
  )
  assert.deepEqual(
    (q.bipolarConfig?.rightColumns || []).map(x => x.text),
    ['Agree', 'Strongly Agree'],
  )
  assert.equal(q.bipolarConfig?.leftLabel, 'Negative')
  assert.equal(q.bipolarConfig?.rightLabel, 'Positive')
  assert.ok(!q.importMeta?.partial)
})

test('Phase 2: semantic_diff label pairs', () => {
  const { q } = runtimeByCode(phase2Fixture, 'SD1')
  assert.deepEqual(
    (q.semanticDiffConfig?.rows || []).map(x => [x.leftLabel, x.rightLabel]),
    [
      ['Cheap', 'Premium'],
      ['Boring', 'Exciting'],
    ],
  )
  assert.ok(!q.importMeta?.partial)
})

test('Phase 2: bipolar without Matrix structure stays partial + GRID_STRUCTURE', () => {
  const items = [
    { code: 'BP9', itemType: 'question', questionType: 'bipolar_matrix', text: 'Agree?' },
  ]
  const { codeToId } = mapCodesToIds(items)
  const warnings = []
  const runtime = buildRuntimeItems(items, codeToId, { warnings })
  const q = runtime.find(i => i.id === codeToId.get('BP9'))
  assert.ok(q.importMeta?.partial)
  assert.ok(warnings.some(w => w.code === 'GRID_STRUCTURE'))
})

// ── Phase 3 (Items typeConfig) ──────────────────────────────────────────────

test('Phase 3: slider typeConfig → sliderConfig', () => {
  const { q } = runtimeByCode(phase3Fixture, 'SL1')
  assert.equal(q.sliderConfig.min, 0)
  assert.equal(q.sliderConfig.max, 10)
  assert.deepEqual(
    (q.sliderConfig.labels || []).map(l => [l.value, l.label]),
    [[0, 'Nothing'], [10, 'A lot']],
  )
  assert.ok(!q.importMeta?.partial)
})

test('Phase 3: nps typeConfig → npsConfig', () => {
  const { q } = runtimeByCode(phase3Fixture, 'NPS1')
  assert.equal(q.npsConfig.minLabel, 'Not likely')
  assert.equal(q.npsConfig.maxLabel, 'Very likely')
  assert.ok(!q.importMeta?.partial)
})

test('Phase 3: star_rating typeConfig → starRatingConfig', () => {
  const { q } = runtimeByCode(phase3Fixture, 'ST1')
  assert.equal(q.starRatingConfig.stars, 5)
  assert.equal(q.starRatingConfig.minLabel, 'Poor')
  assert.equal(q.starRatingConfig.maxLabel, 'Excellent')
  assert.ok(!q.importMeta?.partial)
})

test('Phase 3: date typeConfig → dateConfig', () => {
  const { q } = runtimeByCode(phase3Fixture, 'D1')
  assert.equal(q.dateConfig.format, 'YYYY-MM-DD')
  assert.equal(q.dateConfig.minDate, '2020-01-01')
  assert.ok(!q.importMeta?.partial)
})

test('Phase 3: phone clears partial with stem only', () => {
  const { q, warnings } = runtimeByCode(phase3Fixture, 'PH1')
  assert.ok(!q.importMeta?.partial)
  assert.ok(!warnings.some(w => w.code === 'PARTIAL_TYPE' && w.message.includes('PH1')))
})

test('Phase 3: slider without typeConfig stays partial + SCALE_CONFIG', () => {
  const items = [
    { code: 'SL9', itemType: 'question', questionType: 'slider', text: 'Score' },
  ]
  const { codeToId } = mapCodesToIds(items)
  const warnings = []
  const runtime = buildRuntimeItems(items, codeToId, { warnings })
  const q = runtime.find(i => i.id === codeToId.get('SL9'))
  assert.ok(q.importMeta?.partial)
  assert.ok(warnings.some(w => w.code === 'SCALE_CONFIG'))
})

// ── Phase 4 (Cascade tree) ──────────────────────────────────────────────────

test('Phase 4: cascadeRows → cascadeConfig.items tree', () => {
  const { q } = runtimeByCode(phase4Fixture, 'CASC1')
  const items = q.cascadeConfig?.items || []
  const l1 = items.filter(i => i.level === 0).map(i => i.label).sort()
  assert.deepEqual(l1, ['CA', 'US'])
  const us = items.find(i => i.level === 0 && i.label === 'US')
  const caStates = items.filter(i => i.level === 1 && i.parentId === us.id).map(i => i.label).sort()
  assert.deepEqual(caStates, ['California', 'Texas'])
  const cal = items.find(i => i.level === 1 && i.label === 'California')
  const cities = items.filter(i => i.level === 2 && i.parentId === cal.id).map(i => i.label).sort()
  assert.deepEqual(cities, ['Los Angeles', 'San Francisco'])
  assert.deepEqual(q.cascadeConfig.levelLabels, ['Country', 'State', 'City'])
  assert.ok(!q.importMeta?.partial)
})

test('Phase 4: cascade without Cascade rows stays partial + CASCADE_TREE', () => {
  const items = [
    { code: 'C9', itemType: 'question', questionType: 'cascade', text: 'Region' },
  ]
  const { codeToId } = mapCodesToIds(items)
  const warnings = []
  const runtime = buildRuntimeItems(items, codeToId, { warnings })
  const q = runtime.find(i => i.id === codeToId.get('C9'))
  assert.ok(q.importMeta?.partial)
  assert.ok(warnings.some(w => w.code === 'CASCADE_TREE'))
})

// ── Phase 5 (Logic parity) ──────────────────────────────────────────────────

test('Phase 5: choice terminate resolves optionIds', () => {
  const { codeToId, warnings, runtime } = buildFromFixture(phase5Fixture)
  const q = runtime.find(i => i.id === codeToId.get('Q1'))
  assert.equal(q.terminationRules.length, 1)
  assert.deepEqual(q.terminationRules[0].optionIds, [codeToId.get('Q1_O2')])
  assert.equal(q.terminationRules[0].ruleType, 'choice')
  assert.ok(!warnings.some(w => w.code === 'LOGIC_UNSUPPORTED' && w.message.includes('Q1')))
})

test('Phase 5: matrix rule resolves row/column ids', () => {
  const { codeToId, warnings, runtime } = buildFromFixture(phase5Fixture)
  const q = runtime.find(i => i.id === codeToId.get('Q2'))
  assert.equal(q.terminationRules[0].ruleType, 'matrix')
  assert.equal(q.terminationRules[0].matrixRowId, codeToId.get('Q2_R1'))
  assert.deepEqual(q.terminationRules[0].matrixColumnIds, [codeToId.get('Q2_C1')])
  assert.ok(!warnings.some(w => w.code === 'LOGIC_UNSUPPORTED' && w.message.includes('Q2')))
})

test('Phase 5: date rule coerces ruleType=date', () => {
  const { codeToId, runtime } = buildFromFixture(phase5Fixture)
  const q = runtime.find(i => i.id === codeToId.get('Q3'))
  assert.equal(q.terminationRules[0].ruleType, 'date')
  assert.equal(q.terminationRules[0].textValue, '2020-01-01')
})

test('Phase 5: slider branch coerces ruleType=slider + target', () => {
  const { codeToId, runtime } = buildFromFixture(phase5Fixture)
  const q = runtime.find(i => i.id === codeToId.get('Q5'))
  assert.equal(q.branchRules[0].ruleType, 'slider')
  assert.equal(q.branchRules[0].targetPageBreakId, codeToId.get('PB1'))
})

test('Phase 5: choice Logic on ranking warns LOGIC_UNSUPPORTED', () => {
  const { warnings } = buildFromFixture(phase5Fixture)
  assert.ok(warnings.some(w => w.code === 'LOGIC_UNSUPPORTED' && w.message.includes('Q4')))
})

// ── Phase 6 (image choice labels) ───────────────────────────────────────────

test('Phase 6: Options → imageChoiceConfig labels; needsImages; no binary', () => {
  const { q, warnings } = runtimeByCode(phase6Fixture, 'IMG1')
  assert.deepEqual(
    (q.imageChoiceConfig?.imageOptions || []).map(o => [o.text, o.terminates, o.image]),
    [['Pack A', false, null], ['Pack B', true, null]],
  )
  assert.ok(!q.importMeta?.partial)
  assert.equal(q.importMeta?.needsImages, true)
  assert.ok(warnings.some(w => w.code === 'IMAGE_ASSETS'))
})

test('Phase 6: multi image choice maps isExclusive', () => {
  const { q } = runtimeByCode(phase6Fixture, 'IMG2')
  assert.deepEqual(
    (q.imageChoiceConfig?.imageOptions || []).map(o => [o.text, o.isExclusive]),
    [['Red', false], ['Blue', true]],
  )
  assert.ok(!q.importMeta?.partial)
})

test('Phase 6: image choice without Options stays partial + IMAGE_OPTIONS', () => {
  const items = [
    { code: 'IMG9', itemType: 'question', questionType: 'image_choice_single', text: 'Pick' },
  ]
  const { codeToId } = mapCodesToIds(items)
  const warnings = []
  const runtime = buildRuntimeItems(items, codeToId, { warnings })
  const q = runtime.find(i => i.id === codeToId.get('IMG9'))
  assert.ok(q.importMeta?.partial)
  assert.ok(warnings.some(w => w.code === 'IMAGE_OPTIONS'))
})
