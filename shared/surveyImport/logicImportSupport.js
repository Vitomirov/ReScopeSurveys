/**
 * Excel/JSON Logic sheet → what the taker engines actually evaluate.
 * Phase 5: coerce + warn; do not invent bipolar/list/cascade rule engines.
 */

/** Choice optionIds rules (single / multi / dropdown). */
export const LOGIC_CHOICE_TYPES = new Set(['single_select', 'multi_select', 'dropdown'])

/** Matrix row/column selection rules. */
export const LOGIC_MATRIX_TYPES = new Set(['matrix'])

/** textOperator + textValue rules. */
export const LOGIC_TEXT_TYPES = new Set(['open_text', 'phone'])

/** Date operator rules. */
export const LOGIC_DATE_TYPES = new Set(['date'])

/** Slider operator rules. */
export const LOGIC_SLIDER_TYPES = new Set(['slider'])

/**
 * Coerce import ruleType to match question type (soft AI/workbook noise).
 * @returns {string} choice | matrix | text | date | slider
 */
export function coerceImportRuleType(questionType, rawRule = {}) {
  const requested = String(rawRule.ruleType || '').trim().toLowerCase()
  if (LOGIC_MATRIX_TYPES.has(questionType)) {
    if (requested === 'text') return 'text'
    return 'matrix'
  }
  if (rawRule.matrixRowCode || requested === 'matrix') return 'matrix'
  if (LOGIC_DATE_TYPES.has(questionType) || requested === 'date') return 'date'
  if (LOGIC_SLIDER_TYPES.has(questionType) || requested === 'slider') return 'slider'
  if (LOGIC_TEXT_TYPES.has(questionType)) return 'text'
  if (requested === 'text') return 'text'
  return 'choice'
}

/**
 * Push warnings for rules that cannot run (or are incomplete) for this question type.
 * @param {object[]} rules - already-mapped runtime rules (optionIds / matrixRowId filled)
 */
export function warnImportLogicRules(questionType, rules, questionCode, warnings) {
  if (!rules?.length) return

  for (const rule of rules) {
    const rt = rule.ruleType || 'choice'

    if (rt === 'matrix') {
      if (!LOGIC_MATRIX_TYPES.has(questionType)) {
        warnings.push({
          code: 'LOGIC_UNSUPPORTED',
          message: `Logic on ${questionCode}: matrix rules are only supported on matrix questions (not ${questionType}). Finish or remove in the builder.`,
        })
        continue
      }
      if (!rule.matrixRowId) {
        warnings.push({
          code: 'LOGIC_MATRIX_INCOMPLETE',
          message: `Logic on ${questionCode}: matrix rule needs matrixRowCode (and usually matrixColumnCodes).`,
        })
      }
      continue
    }

    if (rt === 'date') {
      if (!LOGIC_DATE_TYPES.has(questionType)) {
        warnings.push({
          code: 'LOGIC_UNSUPPORTED',
          message: `Logic on ${questionCode}: date rules are only supported on date questions (not ${questionType}).`,
        })
      } else if (!String(rule.textValue ?? '').trim()) {
        warnings.push({
          code: 'LOGIC_VALUE_MISSING',
          message: `Logic on ${questionCode}: date rule needs textValue.`,
        })
      }
      continue
    }

    if (rt === 'slider') {
      if (!LOGIC_SLIDER_TYPES.has(questionType)) {
        warnings.push({
          code: 'LOGIC_UNSUPPORTED',
          message: `Logic on ${questionCode}: slider rules are only supported on slider questions (not ${questionType}).`,
        })
      } else if (!String(rule.textValue ?? '').trim()) {
        warnings.push({
          code: 'LOGIC_VALUE_MISSING',
          message: `Logic on ${questionCode}: slider rule needs textValue.`,
        })
      }
      continue
    }

    if (rt === 'text') {
      if (!LOGIC_TEXT_TYPES.has(questionType) && !LOGIC_CHOICE_TYPES.has(questionType)) {
        warnings.push({
          code: 'LOGIC_UNSUPPORTED',
          message: `Logic on ${questionCode}: text rules are supported on open_text / phone (and choice labels); not on ${questionType}.`,
        })
      } else if (!String(rule.textValue ?? '').trim()) {
        warnings.push({
          code: 'LOGIC_VALUE_MISSING',
          message: `Logic on ${questionCode}: text rule needs textValue.`,
        })
      }
      continue
    }

    // choice
    if (!LOGIC_CHOICE_TYPES.has(questionType)) {
      warnings.push({
        code: 'LOGIC_UNSUPPORTED',
        message: `Logic on ${questionCode}: optionCodes / choice rules are only supported on single_select, multi_select, and dropdown (not ${questionType}).`,
      })
      continue
    }
    if (!rule.optionIds?.length) {
      warnings.push({
        code: 'LOGIC_CHOICE_EMPTY',
        message: `Logic on ${questionCode}: choice rule has no resolved optionCodes.`,
      })
    }
  }
}
