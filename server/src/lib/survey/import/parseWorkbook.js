import * as XLSX from 'xlsx'
import { parseYesNo, splitSurveySheetFlat } from '../../../../../shared/surveyImport/workbookSettings.js'
import { MATRIX_AXES_ALL } from '../../../../../shared/surveyImport/excelSheetContract.js'

const MATRIX_AXIS_SET = new Set(MATRIX_AXES_ALL)

function sheetToRows(wb, name) {
  const sheet = wb.Sheets[name]
  if (!sheet) return null
  return XLSX.utils.sheet_to_json(sheet, { defval: '' })
}

function cell(row, ...keys) {
  for (const key of keys) {
    if (row[key] != null && String(row[key]).trim() !== '') return row[key]
  }
  return ''
}

function splitCodes(raw) {
  return String(raw ?? '')
    .split(/[,;|]/)
    .map(s => s.trim())
    .filter(Boolean)
}

function parseSurveyMeta(rows) {
  const flat = {}
  if (!rows) return {}
  for (const row of rows) {
    const key = String(cell(row, 'key', 'Key')).trim()
    const value = String(cell(row, 'value', 'Value')).trim()
    if (key) flat[key] = value
  }
  return splitSurveySheetFlat(flat)
}

function parseOptions(optionRows) {
  const optionsByQuestion = new Map()
  for (const row of optionRows || []) {
    const qCode = String(cell(row, 'questionCode', 'QuestionCode')).trim()
    if (!qCode) continue
    if (!optionsByQuestion.has(qCode)) optionsByQuestion.set(qCode, [])
    optionsByQuestion.get(qCode).push({
      code: String(cell(row, 'optionCode', 'OptionCode')).trim(),
      text: String(cell(row, 'text', 'Text')).trim(),
      terminates: parseYesNo(cell(row, 'terminates', 'Terminates')),
      isExclusive: parseYesNo(cell(row, 'isExclusive', 'IsExclusive')),
    })
  }
  return optionsByQuestion
}

function parseMatrix(matrixRows) {
  const byQuestion = new Map()
  for (const row of matrixRows || []) {
    const qCode = String(cell(row, 'questionCode', 'QuestionCode')).trim()
    if (!qCode) continue
    const axis = String(cell(row, 'axis', 'Axis')).trim().toLowerCase()
    const text = String(cell(row, 'text', 'Text')).trim()
    const code = String(cell(row, 'code', 'Code')).trim()
    const rightText = String(cell(row, 'rightText', 'RightText', 'rightLabel', 'RightLabel')).trim()
    if (!MATRIX_AXIS_SET.has(axis)) continue
    if (!byQuestion.has(qCode)) {
      byQuestion.set(qCode, {
        rows: [],
        columns: [],
        leftColumns: [],
        rightColumns: [],
        pairs: [],
      })
    }
    const bucket = byQuestion.get(qCode)
    if (axis === 'pair') {
      if (!text || !rightText) continue
      bucket.pairs.push({
        leftLabel: text,
        rightLabel: rightText,
        ...(code ? { code } : {}),
      })
      continue
    }
    if (!text) continue
    const entry = { text, ...(code ? { code } : {}) }
    if (axis === 'row') bucket.rows.push(entry)
    else if (axis === 'left_col') bucket.leftColumns.push(entry)
    else if (axis === 'right_col') bucket.rightColumns.push(entry)
    else bucket.columns.push(entry) // col | column
  }
  return byQuestion
}

function parseBipolarMeta(row) {
  const leftLabel = String(cell(row, 'leftLabel', 'LeftLabel')).trim()
  const rightLabel = String(cell(row, 'rightLabel', 'RightLabel')).trim()
  const centerLabel = String(cell(row, 'centerLabel', 'CenterLabel')).trim()
  const showCenterRaw = cell(row, 'showCenter', 'ShowCenter')
  const leftSelectType = String(cell(row, 'leftSelectType', 'LeftSelectType')).trim().toLowerCase()
  const rightSelectType = String(cell(row, 'rightSelectType', 'RightSelectType')).trim().toLowerCase()
  const meta = {}
  if (leftLabel) meta.leftLabel = leftLabel
  if (rightLabel) meta.rightLabel = rightLabel
  if (centerLabel) meta.centerLabel = centerLabel
  if (String(showCenterRaw).trim() !== '') meta.showCenter = parseYesNo(showCenterRaw)
  if (leftSelectType === 'single' || leftSelectType === 'multi') meta.leftSelectType = leftSelectType
  if (rightSelectType === 'single' || rightSelectType === 'multi') meta.rightSelectType = rightSelectType
  return Object.keys(meta).length ? meta : null
}

function optionalNumber(row, ...keys) {
  const raw = cell(row, ...keys)
  if (String(raw).trim() === '') return undefined
  const n = Number(raw)
  return Number.isFinite(n) ? n : undefined
}

/** Phase 3: optional Items columns → typeConfig (slider / nps / star / date). */
function parseTypeConfig(row) {
  const cfg = {}
  const min = optionalNumber(row, 'scaleMin', 'ScaleMin', 'sliderMin', 'SliderMin', 'min')
  const max = optionalNumber(row, 'scaleMax', 'ScaleMax', 'sliderMax', 'SliderMax', 'max')
  const step = optionalNumber(row, 'scaleStep', 'ScaleStep', 'sliderStep', 'SliderStep', 'step')
  if (min != null) cfg.min = min
  if (max != null) cfg.max = max
  if (step != null) cfg.step = step

  const minLabel = String(cell(row, 'minLabel', 'MinLabel')).trim()
  const maxLabel = String(cell(row, 'maxLabel', 'MaxLabel')).trim()
  const instruction = String(cell(row, 'instruction', 'Instruction')).trim()
  if (minLabel) cfg.minLabel = minLabel
  if (maxLabel) cfg.maxLabel = maxLabel
  if (instruction) cfg.instruction = instruction

  const showNumbers = cell(row, 'showNumbers', 'ShowNumbers')
  if (String(showNumbers).trim() !== '') cfg.showNumbers = parseYesNo(showNumbers)
  const showScore = cell(row, 'showScore', 'ShowScore')
  if (String(showScore).trim() !== '') cfg.showScore = parseYesNo(showScore)

  const stars = optionalNumber(row, 'stars', 'Stars')
  if (stars != null) cfg.stars = Math.round(stars)
  const allowHalf = cell(row, 'allowHalf', 'AllowHalf')
  if (String(allowHalf).trim() !== '') cfg.allowHalf = parseYesNo(allowHalf)
  const icon = String(cell(row, 'ratingIcon', 'RatingIcon', 'icon', 'Icon')).trim().toLowerCase()
  if (icon === 'star' || icon === 'heart' || icon === 'thumb') cfg.icon = icon

  const format = String(cell(row, 'dateFormat', 'DateFormat', 'format', 'Format')).trim()
  if (format) cfg.format = format
  const minDate = String(cell(row, 'minDate', 'MinDate')).trim()
  const maxDate = String(cell(row, 'maxDate', 'MaxDate')).trim()
  if (minDate) cfg.minDate = minDate
  if (maxDate) cfg.maxDate = maxDate

  return Object.keys(cfg).length ? cfg : null
}

/** Cascade sheet: questionCode + l1 / l2 / l3 (aliases level1…). */
function parseCascade(cascadeRows) {
  const byQuestion = new Map()
  for (const row of cascadeRows || []) {
    const qCode = String(cell(row, 'questionCode', 'QuestionCode')).trim()
    if (!qCode) continue
    const l1 = String(cell(row, 'l1', 'L1', 'level1', 'Level1')).trim()
    const l2 = String(cell(row, 'l2', 'L2', 'level2', 'Level2')).trim()
    const l3 = String(cell(row, 'l3', 'L3', 'level3', 'Level3')).trim()
    if (!l1) continue
    if (!byQuestion.has(qCode)) byQuestion.set(qCode, [])
    byQuestion.get(qCode).push({ l1, ...(l2 ? { l2 } : {}), ...(l3 ? { l3 } : {}) })
  }
  return byQuestion
}

function parseCascadeLevelLabels(row) {
  const a = String(cell(row, 'level1Label', 'Level1Label', 'cascadeLevel1')).trim()
  const b = String(cell(row, 'level2Label', 'Level2Label', 'cascadeLevel2')).trim()
  const c = String(cell(row, 'level3Label', 'Level3Label', 'cascadeLevel3')).trim()
  if (!a && !b && !c) return null
  return [a || 'Level 1', b || 'Level 2', c || 'Level 3']
}

function parseLogic(logicRows, warnings) {
  const byQuestion = new Map()
  for (const row of logicRows || []) {
    const questionCode = String(cell(row, 'questionCode', 'QuestionCode')).trim()
    if (!questionCode) continue
    const action = String(cell(row, 'action', 'Action')).trim().toLowerCase()
    if (action !== 'terminate' && action !== 'branch') {
      warnings.push({
        code: 'LOGIC_ACTION',
        message: `Logic row for ${questionCode}: unknown action "${action}" (use terminate or branch)`,
      })
      continue
    }
    const optionCodes = splitCodes(cell(row, 'optionCodes', 'OptionCodes', 'options', 'Options'))
    const matchModeRaw = String(cell(row, 'matchMode', 'MatchMode')).trim().toLowerCase()
    const matchMode = matchModeRaw === 'all' ? 'all' : 'any'
    const targetPageCode = String(cell(row, 'targetPageCode', 'TargetPageCode', 'target')).trim()
    const note = String(cell(row, 'note', 'Note')).trim()
    // ruleType / matchMode coerced in schema normalize — pass through raw blanks/junk
    const ruleType = String(cell(row, 'ruleType', 'RuleType')).trim().toLowerCase() || undefined
    const textOperator = String(cell(row, 'textOperator', 'TextOperator')).trim() || undefined
    const textValue = String(cell(row, 'textValue', 'TextValue')).trim() || undefined
    const textValue2 = String(cell(row, 'textValue2', 'TextValue2')).trim() || undefined
    const matrixRowCode = String(cell(row, 'matrixRowCode', 'MatrixRowCode')).trim() || undefined
    const matrixColumnCodes = splitCodes(cell(row, 'matrixColumnCodes', 'MatrixColumnCodes'))

    if (!byQuestion.has(questionCode)) byQuestion.set(questionCode, [])
    byQuestion.get(questionCode).push({
      action,
      optionCodes: optionCodes.length ? optionCodes : undefined,
      matchMode,
      targetPageCode: targetPageCode || undefined,
      note: note || undefined,
      ...(ruleType ? { ruleType } : {}),
      textOperator,
      textValue,
      textValue2,
      matrixRowCode,
      matrixColumnCodes: matrixColumnCodes.length ? matrixColumnCodes : undefined,
    })
  }
  return byQuestion
}

export function parseWorkbookBuffer(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const warnings = []
  const survey = parseSurveyMeta(sheetToRows(wb, 'Survey'))

  const itemRows = sheetToRows(wb, 'Items') || []
  const optionsByQuestion = parseOptions(sheetToRows(wb, 'Options'))
  const matrixByQuestion = parseMatrix(sheetToRows(wb, 'Matrix'))
  const cascadeByQuestion = parseCascade(sheetToRows(wb, 'Cascade'))
  const logicByQuestion = parseLogic(sheetToRows(wb, 'Logic'), warnings)

  const items = []
  for (const row of itemRows) {
    const code = String(cell(row, 'code', 'Code')).trim()
    if (!code) continue
    const itemType = String(cell(row, 'itemType', 'ItemType') || 'question').trim()
    const item = { code, itemType }

    if (itemType === 'page_break') {
      const lockSeconds = Number(cell(row, 'navigationLockSeconds', 'NavigationLockSeconds'))
      if (Number.isFinite(lockSeconds) && lockSeconds > 0) {
        item.navigationLockSeconds = Math.round(lockSeconds)
      }
      items.push(item)
      continue
    }

    if (itemType === 'text_block') {
      item.title = String(cell(row, 'title', 'Title')).trim()
      item.content = String(cell(row, 'content', 'Content')).trim()
      items.push(item)
      continue
    }

    if (itemType === 'question') {
      item.questionType = String(cell(row, 'questionType', 'QuestionType') || 'single_select').trim()
      item.text = String(cell(row, 'text', 'Text')).trim()
      item.required = !['n', 'no', 'false', '0'].includes(
        String(cell(row, 'required', 'Required') || 'Y').trim().toLowerCase(),
      )
      const multiline = cell(row, 'multiline', 'Multiline')
      if (String(multiline).trim() !== '') item.multiline = parseYesNo(multiline)
      const randomize = cell(row, 'randomizeOptions', 'RandomizeOptions')
      if (String(randomize).trim() !== '') item.randomizeOptions = parseYesNo(randomize)

      const terminationLogic = String(cell(row, 'terminationLogic', 'TerminationLogic')).trim().toLowerCase()
      if (terminationLogic === 'if_any' || terminationLogic === 'if_none') {
        item.terminationLogic = terminationLogic
      }
      const branchLogic = String(cell(row, 'branchLogic', 'BranchLogic')).trim().toLowerCase()
      if (branchLogic === 'if_any' || branchLogic === 'if_none') {
        item.branchLogic = branchLogic
      }
      const branchNone = String(cell(row, 'branchNoneTargetCode', 'BranchNoneTargetCode')).trim()
      if (branchNone) item.branchNoneTargetCode = branchNone

      const opts = optionsByQuestion.get(code)
      if (opts?.length) item.options = opts.filter(o => o.code && o.text)

      const matrix = matrixByQuestion.get(code)
      if (matrix?.rows?.length) item.matrixRows = matrix.rows
      if (matrix?.columns?.length) item.matrixColumns = matrix.columns
      if (matrix?.leftColumns?.length) item.matrixLeftColumns = matrix.leftColumns
      if (matrix?.rightColumns?.length) item.matrixRightColumns = matrix.rightColumns
      if (matrix?.pairs?.length) item.semanticPairs = matrix.pairs

      const bipolarMeta = parseBipolarMeta(row)
      if (bipolarMeta) item.bipolarMeta = bipolarMeta

      const typeConfig = parseTypeConfig(row)
      if (typeConfig) item.typeConfig = typeConfig

      const cascadeRows = cascadeByQuestion.get(code)
      if (cascadeRows?.length) item.cascadeRows = cascadeRows
      const cascadeLevelLabels = parseCascadeLevelLabels(row)
      if (cascadeLevelLabels) item.cascadeLevelLabels = cascadeLevelLabels

      const logic = logicByQuestion.get(code)
      if (logic?.length) {
        const terminationRules = logic.filter(r => r.action === 'terminate').map(({ action, ...rest }) => rest)
        const branchRules = logic.filter(r => r.action === 'branch').map(({ action, ...rest }) => rest)
        if (terminationRules.length) item.terminationRules = terminationRules
        if (branchRules.length) item.branchRules = branchRules
      }

      items.push(item)
      continue
    }

    // group / termination_block — accept as stubs for forward-compat
    if (itemType === 'group' || itemType === 'termination_block') {
      item.title = String(cell(row, 'title', 'Title')).trim()
      items.push(item)
      continue
    }

    warnings.push({ code: 'ITEM_TYPE', message: `Unknown itemType "${itemType}" for ${code}` })
  }

  if (!items.length) {
    warnings.push({ code: 'NO_ITEMS', message: 'Workbook Items sheet has no importable rows.' })
  }

  return {
    survey,
    items,
    warnings,
    schemaVersion: 1,
  }
}
