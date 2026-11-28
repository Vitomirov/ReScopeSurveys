import { randomUUID } from 'node:crypto'
import { tierForQuestionType } from '../../../../../shared/surveyImport/questionTiers.js'
import {
  PHASE1_LIST_TYPES,
  PHASE2_GRID_TYPES,
  PHASE3_CONFIG_TYPES,
  PHASE4_CASCADE_TYPES,
  PHASE6_IMAGE_TYPES,
} from '../../../../../shared/surveyImport/excelSheetContract.js'
import { buildTreeFromRows } from '../../../../../shared/surveyImport/cascadeTree.js'
import {
  coerceImportRuleType,
  warnImportLogicRules,
} from '../../../../../shared/surveyImport/logicImportSupport.js'
import { createQuestionConfigBundle } from '../../../../../shared/survey/questionConfigDefaults.js'

/** Options sheet / outline labels → list-type configs (not choice `options`). */
const LIST_LABEL_TYPES = new Set(PHASE1_LIST_TYPES)
const GRID_STRUCTURE_TYPES = new Set(PHASE2_GRID_TYPES)
const SCALE_CONFIG_TYPES = new Set(PHASE3_CONFIG_TYPES)
const CASCADE_TYPES = new Set(PHASE4_CASCADE_TYPES)
const IMAGE_LABEL_TYPES = new Set(PHASE6_IMAGE_TYPES)

const DATE_FORMATS = new Set(['inherit', 'MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'])
const STAR_ICONS = new Set(['star', 'heart', 'thumb'])

function baseVisibility() {
  return { enabled: false, mode: 'show_if', conditions: [] }
}

function makeOption(text, id) {
  return {
    id,
    text,
    anchorPosition: null,
    isExclusive: false,
    terminates: false,
    openText: { enabled: false, required: false, placeholder: 'Please specify' },
  }
}

function makeQuestionSkeleton(questionType, text, id, { partial = false } = {}) {
  const typeConfigs = createQuestionConfigBundle(() => randomUUID())
  const base = {
    id,
    itemType: 'question',
    questionType,
    text: text || '',
    required: true,
    groupId: null,
    isEmailField: false,
    pipedOptionsConfig: {
      enabled: false,
      sourceQuestionId: null,
      matrixRowId: null,
      matrixPipeMode: 'rows',
    },
    visibility: baseVisibility(),
    options: [],
    minSelections: null,
    maxSelections: null,
    randomizeOptions: false,
    terminationRules: [],
    terminationLogic: 'if_any',
    branchRules: [],
    branchLogic: 'if_any',
    branchNoneTargetPageBreakId: '',
    externalRedirectRules: [],
    externalRedirectLogic: 'if_any',
    externalRedirectNoneUrl: '',
    ...typeConfigs,
  }
  if (partial) {
    base.importMeta = { partial: true }
  }
  return base
}

function mergeImportMeta(q, patch) {
  q.importMeta = { ...(q.importMeta || {}), ...patch }
}

function resolveOptionIds(optionCodes, codeToId, questionCode, warnings) {
  if (!optionCodes?.length) return []
  const ids = []
  for (const code of optionCodes) {
    const id = codeToId.get(code)
    if (!id) {
      warnings.push({
        code: 'LOGIC_OPTION',
        message: `Logic on ${questionCode}: unknown option code ${code}`,
      })
      continue
    }
    ids.push(id)
  }
  return ids
}

function mapImportRules(rawRules, codeToId, questionCode, warnings, {
  requireTarget = false,
  questionType = '',
} = {}) {
  if (!rawRules?.length) return []
  return rawRules.map(raw => {
    const ruleType = coerceImportRuleType(questionType, raw)
    const rule = {
      id: randomUUID(),
      ruleType,
      matchMode: raw.matchMode === 'all' ? 'all' : 'any',
      optionIds: resolveOptionIds(raw.optionCodes, codeToId, questionCode, warnings),
      matrixRowId: '',
      matrixColumnIds: [],
      textOperator: raw.textOperator || (
        ruleType === 'date' || ruleType === 'slider' ? 'eq' : 'contains'
      ),
      textValue: raw.textValue || '',
      textValue2: raw.textValue2 || '',
      note: raw.note || '',
    }
    if (raw.matrixRowCode) {
      const rowId = codeToId.get(raw.matrixRowCode)
      if (rowId) rule.matrixRowId = rowId
      else {
        warnings.push({
          code: 'LOGIC_MATRIX_ROW',
          message: `Logic on ${questionCode}: unknown matrix row code ${raw.matrixRowCode}`,
        })
      }
    }
    if (raw.matrixColumnCodes?.length) {
      rule.matrixColumnIds = resolveOptionIds(raw.matrixColumnCodes, codeToId, questionCode, warnings)
    }
    if (requireTarget) {
      const targetCode = raw.targetPageCode
      if (!targetCode) {
        warnings.push({
          code: 'BRANCH_TARGET',
          message: `Branch on ${questionCode}: missing targetPageCode (page_break code)`,
        })
        rule.targetPageBreakId = ''
      } else if (targetCode === '__start__') {
        rule.targetPageBreakId = '__start__'
      } else {
        const targetId = codeToId.get(targetCode)
        if (!targetId) {
          warnings.push({
            code: 'BRANCH_TARGET',
            message: `Branch on ${questionCode}: unknown targetPageCode ${targetCode}`,
          })
          rule.targetPageBreakId = ''
        } else {
          rule.targetPageBreakId = targetId
        }
      }
    }
    return rule
  })
}

function labeledId(entry, codeToId) {
  const id = (entry.code && codeToId.get(entry.code)) || randomUUID()
  if (entry.code) codeToId.set(entry.code, id)
  return id
}

function mapTextLabels(entries, codeToId) {
  return (entries || []).map(e => ({ id: labeledId(e, codeToId), text: e.text }))
}

function applyMatrixLabels(q, raw, codeToId) {
  if (raw.questionType !== 'matrix') return false
  if (!raw.matrixRows?.length && !raw.matrixColumns?.length) return false
  const rows = mapTextLabels(raw.matrixRows, codeToId)
  const columns = mapTextLabels(raw.matrixColumns, codeToId)
  q.matrixConfig = {
    ...q.matrixConfig,
    rows: rows.length ? rows : q.matrixConfig.rows,
    columns: columns.length ? columns : q.matrixConfig.columns,
  }
  return true
}

function applyBipolarLabels(q, raw, codeToId) {
  if (raw.questionType !== 'bipolar_matrix') return false
  const rows = mapTextLabels(raw.matrixRows, codeToId)
  const leftColumns = mapTextLabels(raw.matrixLeftColumns, codeToId)
  const rightColumns = mapTextLabels(raw.matrixRightColumns, codeToId)
  if (!rows.length && !leftColumns.length && !rightColumns.length) return false

  const meta = raw.bipolarMeta || {}
  q.bipolarConfig = {
    ...q.bipolarConfig,
    rows: rows.length ? rows : q.bipolarConfig.rows,
    leftColumns: leftColumns.length ? leftColumns : q.bipolarConfig.leftColumns,
    rightColumns: rightColumns.length ? rightColumns : q.bipolarConfig.rightColumns,
    ...(meta.leftLabel != null ? { leftLabel: meta.leftLabel } : {}),
    ...(meta.rightLabel != null ? { rightLabel: meta.rightLabel } : {}),
    ...(meta.centerLabel != null ? { centerLabel: meta.centerLabel } : {}),
    ...(meta.showCenter != null ? { showCenter: Boolean(meta.showCenter) } : {}),
    ...(meta.leftSelectType ? { leftSelectType: meta.leftSelectType } : {}),
    ...(meta.rightSelectType ? { rightSelectType: meta.rightSelectType } : {}),
  }
  return rows.length > 0 && (leftColumns.length > 0 || rightColumns.length > 0)
}

function applySemanticPairs(q, raw, codeToId) {
  if (raw.questionType !== 'semantic_diff') return false
  if (!raw.semanticPairs?.length) return false
  q.semanticDiffConfig = {
    ...q.semanticDiffConfig,
    rows: raw.semanticPairs.map(p => ({
      id: labeledId(p, codeToId),
      leftLabel: p.leftLabel,
      rightLabel: p.rightLabel,
    })),
  }
  return true
}

function hasTypeConfig(raw) {
  return raw.typeConfig && typeof raw.typeConfig === 'object' && Object.keys(raw.typeConfig).length > 0
}

/** Phone has no type settings — stem is enough. Others need typeConfig fields. */
function isScaleConfigReady(raw) {
  if (!SCALE_CONFIG_TYPES.has(raw.questionType)) return false
  if (raw.questionType === 'phone') return true
  return hasTypeConfig(raw)
}

function isCascadeReady(raw) {
  return CASCADE_TYPES.has(raw.questionType) && raw.cascadeRows?.length > 0
}

function applyCascadeTree(q, raw) {
  if (!isCascadeReady(raw)) return false
  const makeItem = (label, level, parentId) => ({
    id: randomUUID(),
    label,
    level,
    parentId,
  })
  const items = buildTreeFromRows(raw.cascadeRows, makeItem, [], true)
  if (!items.length) return false
  q.cascadeConfig = {
    ...q.cascadeConfig,
    items,
    ...(Array.isArray(raw.cascadeLevelLabels) && raw.cascadeLevelLabels.length === 3
      ? { levelLabels: raw.cascadeLevelLabels }
      : {}),
  }
  return true
}

function applyScaleTypeConfig(q, raw) {
  if (!SCALE_CONFIG_TYPES.has(raw.questionType)) return false
  if (raw.questionType === 'phone') return true
  if (!hasTypeConfig(raw)) return false
  const cfg = raw.typeConfig

  if (raw.questionType === 'slider') {
    const min = cfg.min != null ? Number(cfg.min) : q.sliderConfig.min
    const max = cfg.max != null ? Number(cfg.max) : q.sliderConfig.max
    const step = cfg.step != null ? Number(cfg.step) : q.sliderConfig.step
    const patch = {
      ...q.sliderConfig,
      min: Number.isFinite(min) ? min : q.sliderConfig.min,
      max: Number.isFinite(max) ? max : q.sliderConfig.max,
      step: Number.isFinite(step) && step > 0 ? step : q.sliderConfig.step,
    }
    if (cfg.showNumbers != null) patch.showNumbers = Boolean(cfg.showNumbers)
    if (cfg.instruction != null) patch.instruction = String(cfg.instruction)
    if (cfg.minLabel != null || cfg.maxLabel != null) {
      patch.labels = [
        { id: randomUUID(), value: patch.min, label: cfg.minLabel != null ? String(cfg.minLabel) : '' },
        { id: randomUUID(), value: patch.max, label: cfg.maxLabel != null ? String(cfg.maxLabel) : '' },
      ]
    }
    q.sliderConfig = patch
    return true
  }

  if (raw.questionType === 'nps') {
    q.npsConfig = {
      ...q.npsConfig,
      ...(cfg.minLabel != null ? { minLabel: String(cfg.minLabel) } : {}),
      ...(cfg.maxLabel != null ? { maxLabel: String(cfg.maxLabel) } : {}),
      ...(cfg.instruction != null ? { instruction: String(cfg.instruction) } : {}),
      ...(cfg.showScore != null ? { showScore: Boolean(cfg.showScore) } : {}),
    }
    return true
  }

  if (raw.questionType === 'star_rating') {
    const stars = cfg.stars != null ? Math.round(Number(cfg.stars)) : q.starRatingConfig.stars
    const icon = String(cfg.icon || '').toLowerCase()
    q.starRatingConfig = {
      ...q.starRatingConfig,
      stars: Number.isFinite(stars) && stars > 0 ? stars : q.starRatingConfig.stars,
      ...(cfg.allowHalf != null ? { allowHalf: Boolean(cfg.allowHalf) } : {}),
      ...(STAR_ICONS.has(icon) ? { icon } : {}),
      ...(cfg.minLabel != null ? { minLabel: String(cfg.minLabel) } : {}),
      ...(cfg.maxLabel != null ? { maxLabel: String(cfg.maxLabel) } : {}),
      ...(cfg.instruction != null ? { instruction: String(cfg.instruction) } : {}),
    }
    return true
  }

  if (raw.questionType === 'date') {
    const format = String(cfg.format || '').trim()
    q.dateConfig = {
      ...q.dateConfig,
      ...(DATE_FORMATS.has(format) ? { format } : {}),
      ...(cfg.minDate != null ? { minDate: String(cfg.minDate) } : {}),
      ...(cfg.maxDate != null ? { maxDate: String(cfg.maxDate) } : {}),
    }
    return true
  }

  return false
}

function optionRuntimeId(opt, codeToId) {
  return labeledId(opt, codeToId)
}

/** Map import `options` into ranking / constant_sum / maxdiff / textbox_list / card_sort configs. */
function applyListLabels(q, raw, codeToId) {
  if (!LIST_LABEL_TYPES.has(raw.questionType) || !raw.options?.length) return false
  const opts = raw.options

  if (raw.questionType === 'ranking') {
    q.rankingConfig = {
      ...q.rankingConfig,
      items: opts.map(o => ({ id: optionRuntimeId(o, codeToId), text: o.text })),
    }
    return true
  }
  if (raw.questionType === 'constant_sum') {
    q.constantSumConfig = {
      ...q.constantSumConfig,
      items: opts.map(o => ({ id: optionRuntimeId(o, codeToId), label: o.text })),
    }
    return true
  }
  if (raw.questionType === 'maxdiff') {
    q.maxDiffConfig = {
      ...q.maxDiffConfig,
      items: opts.map(o => ({ id: optionRuntimeId(o, codeToId), text: o.text })),
    }
    return true
  }
  if (raw.questionType === 'textbox_list') {
    q.textboxListConfig = {
      ...q.textboxListConfig,
      rows: opts.map(o => ({ id: optionRuntimeId(o, codeToId), label: o.text })),
    }
    return true
  }
  if (raw.questionType === 'card_sort') {
    q.cardSortConfig = {
      ...q.cardSortConfig,
      cards: opts.map(o => ({
        id: optionRuntimeId(o, codeToId),
        text: o.text,
        description: '',
      })),
    }
    return true
  }
  return false
}

/** Phase 6: Options → image choice labels (no binary images). */
function applyImageChoiceLabels(q, raw, codeToId) {
  if (!IMAGE_LABEL_TYPES.has(raw.questionType) || !raw.options?.length) return false
  const placeholder = q.imageChoiceConfig?.imageOptions?.[0]?.openText?.placeholder || 'Please specify'
  q.imageChoiceConfig = {
    ...q.imageChoiceConfig,
    imageOptions: raw.options.map(o => ({
      id: optionRuntimeId(o, codeToId),
      text: o.text,
      image: null,
      imageAlt: '',
      terminates: Boolean(o.terminates),
      isExclusive: Boolean(o.isExclusive),
      openText: { enabled: false, placeholder },
    })),
  }
  return true
}

export function buildRuntimeItems(importItems, codeToId, { warnings = [] } = {}) {
  const out = []

  // Pre-register matrix / bipolar / semantic codes so Logic can resolve them
  for (const raw of importItems) {
    for (const label of [
      ...(raw.matrixRows || []),
      ...(raw.matrixColumns || []),
      ...(raw.matrixLeftColumns || []),
      ...(raw.matrixRightColumns || []),
      ...(raw.semanticPairs || []),
    ]) {
      if (label.code && !codeToId.has(label.code)) {
        codeToId.set(label.code, randomUUID())
      }
    }
  }

  for (const raw of importItems) {
    const id = codeToId.get(raw.code)
    if (!id) {
      warnings.push({ code: 'MISSING_CODE', message: `No id for code ${raw.code}` })
      continue
    }

    if (raw.itemType === 'page_break') {
      const seconds = Number(raw.navigationLockSeconds)
      out.push({
        id,
        itemType: 'page_break',
        visibility: baseVisibility(),
        navigationLock: Number.isFinite(seconds) && seconds > 0
          ? { enabled: true, seconds: Math.round(seconds) }
          : { enabled: false, seconds: 10 },
      })
      continue
    }

    if (raw.itemType === 'text_block') {
      out.push({
        id,
        itemType: 'text_block',
        title: raw.title || '',
        content: raw.content || raw.text || '',
        image: null,
        imageCaption: '',
        visibility: baseVisibility(),
      })
      continue
    }

    if (raw.itemType === 'group') {
      out.push({
        id,
        itemType: 'group',
        title: raw.title || 'Group',
        collapsed: false,
        color: null,
        visibility: baseVisibility(),
        navigationLock: { enabled: false, seconds: 10 },
      })
      continue
    }

    if (raw.itemType === 'termination_block') {
      out.push({
        id,
        itemType: 'termination_block',
        title: raw.title || '',
        conditions: [],
        importMeta: { stub: true },
      })
      warnings.push({
        code: 'TERMINATION_BLOCK_STUB',
        message: `${raw.code}: termination block imported without conditions — finish in the builder.`,
      })
      continue
    }

    if (raw.itemType !== 'question') continue

    const tier = tierForQuestionType(raw.questionType)
    const qt = raw.questionType
    const listLabelsReady = LIST_LABEL_TYPES.has(qt) && raw.options?.length > 0
    const imageLabelsReady = IMAGE_LABEL_TYPES.has(qt) && raw.options?.length > 0
    const bipolarReady = qt === 'bipolar_matrix'
      && raw.matrixRows?.length
      && (raw.matrixLeftColumns?.length || raw.matrixRightColumns?.length)
    const semanticReady = qt === 'semantic_diff' && raw.semanticPairs?.length > 0
    const gridReady = bipolarReady || semanticReady
    const scaleReady = isScaleConfigReady(raw)
    const cascadeReady = isCascadeReady(raw)
    // Incomplete structure → partial (Tier A after Phase 7; not based on Tier B)
    const needsStructure = LIST_LABEL_TYPES.has(qt)
      || IMAGE_LABEL_TYPES.has(qt)
      || GRID_STRUCTURE_TYPES.has(qt)
      || CASCADE_TYPES.has(qt)
      || (SCALE_CONFIG_TYPES.has(qt) && qt !== 'phone')
    const structureReady = listLabelsReady || imageLabelsReady || gridReady || cascadeReady
      || (SCALE_CONFIG_TYPES.has(qt) && scaleReady)
    const partial = needsStructure && !structureReady
    const q = makeQuestionSkeleton(raw.questionType, raw.text, id, { partial })

    q.required = raw.required !== false
    if (raw.questionType === 'open_text') {
      q.openTextConfig.multiline = Boolean(raw.multiline)
      q.required = raw.required === true
    }
    if (raw.randomizeOptions != null) q.randomizeOptions = Boolean(raw.randomizeOptions)

    if (['single_select', 'multi_select', 'dropdown'].includes(raw.questionType)) {
      if (raw.options?.length) {
        q.options = raw.options.map(opt => {
          const oid = optionRuntimeId(opt, codeToId)
          const option = makeOption(opt.text, oid)
          if (opt.terminates) option.terminates = true
          if (opt.isExclusive) option.isExclusive = true
          return option
        })
      } else {
        warnings.push({
          code: 'CHOICE_OPTIONS',
          message: `${raw.code}: add answer options in the builder before going Live.`,
        })
      }
    }

    applyListLabels(q, raw, codeToId)
    if (LIST_LABEL_TYPES.has(raw.questionType) && !raw.options?.length) {
      warnings.push({
        code: 'LIST_OPTIONS',
        message: `${raw.code}: add labels on the Options sheet (or finish in the builder) before going Live.`,
      })
    }

    if (applyImageChoiceLabels(q, raw, codeToId)) {
      mergeImportMeta(q, { needsImages: true })
      warnings.push({
        code: 'IMAGE_ASSETS',
        message: `${raw.code}: option labels imported — add images in the builder before going Live (Excel does not import binaries).`,
      })
    } else if (IMAGE_LABEL_TYPES.has(raw.questionType) && !raw.options?.length) {
      warnings.push({
        code: 'IMAGE_OPTIONS',
        message: `${raw.code}: add image option labels on the Options sheet (or finish in the builder) before going Live.`,
      })
    }

    const matrixApplied = applyMatrixLabels(q, raw, codeToId)
    if (raw.questionType === 'matrix' && tier === 'A' && !matrixApplied) {
      mergeImportMeta(q, { needsMatrixReview: true })
      warnings.push({
        code: 'MATRIX_DEFAULTS',
        message: `${raw.code}: matrix uses default rows/columns — confirm labels in the builder.`,
      })
    }

    applyBipolarLabels(q, raw, codeToId)
    applySemanticPairs(q, raw, codeToId)
    if (GRID_STRUCTURE_TYPES.has(raw.questionType) && !gridReady) {
      warnings.push({
        code: 'GRID_STRUCTURE',
        message: `${raw.code}: add Matrix sheet structure (or finish in the builder) before going Live.`,
      })
    }

    applyScaleTypeConfig(q, raw)
    if (SCALE_CONFIG_TYPES.has(raw.questionType) && raw.questionType !== 'phone' && !hasTypeConfig(raw)) {
      warnings.push({
        code: 'SCALE_CONFIG',
        message: `${raw.code}: set Items typeConfig columns (or finish in the builder) before going Live.`,
      })
    }

    applyCascadeTree(q, raw)
    if (CASCADE_TYPES.has(raw.questionType) && !cascadeReady) {
      warnings.push({
        code: 'CASCADE_TREE',
        message: `${raw.code}: add Cascade sheet rows (l1/l2/l3) or finish in the builder before going Live.`,
      })
    }

    if (raw.terminationLogic) q.terminationLogic = raw.terminationLogic
    if (raw.branchLogic) q.branchLogic = raw.branchLogic
    if (raw.branchNoneTargetCode) {
      if (raw.branchNoneTargetCode === '__start__') {
        q.branchNoneTargetPageBreakId = '__start__'
      } else {
        const tid = codeToId.get(raw.branchNoneTargetCode)
        if (tid) q.branchNoneTargetPageBreakId = tid
        else {
          warnings.push({
            code: 'BRANCH_NONE_TARGET',
            message: `Question ${raw.code}: unknown branchNoneTargetCode ${raw.branchNoneTargetCode}`,
          })
        }
      }
    }

    q.terminationRules = mapImportRules(raw.terminationRules, codeToId, raw.code, warnings, {
      questionType: raw.questionType,
    })
    q.branchRules = mapImportRules(raw.branchRules, codeToId, raw.code, warnings, {
      requireTarget: true,
      questionType: raw.questionType,
    })
    warnImportLogicRules(raw.questionType, q.terminationRules, raw.code, warnings)
    warnImportLogicRules(raw.questionType, q.branchRules, raw.code, warnings)

    if (partial) {
      warnings.push({
        code: 'PARTIAL_TYPE',
        message: `${raw.code} (${raw.questionType}): finish type setup in the builder before going Live.`,
      })
    }

    out.push(q)
  }

  return out
}
