/** Question type tiers for survey import (shared client + server). */

/** Fully supported for Excel/JSON structure import (Phase 7). */
export const TIER_A_FULL = new Set([
  'single_select',
  'multi_select',
  'dropdown',
  'open_text',
  'matrix',
  'page_break',
  'text_block',
  'ranking',
  'constant_sum',
  'maxdiff',
  'textbox_list',
  'card_sort',
  'bipolar_matrix',
  'semantic_diff',
  'slider',
  'nps',
  'star_rating',
  'date',
  'phone',
  'cascade',
  'image_choice_single',
  'image_choice_multi',
])

/**
 * Reserved for future stubs. Empty after Phase 7 promote.
 * Keep the export so older docs/tests can import the name.
 */
export const TIER_B_PARTIAL = new Set([])

/** Legacy / AI payloads → builder questionType keys */
export const IMPORT_QUESTION_TYPE_ALIASES = {
  max_diff: 'maxdiff',
  semantic_differential: 'semantic_diff',
  bipolar: 'bipolar_matrix',
  image_choice: 'image_choice_single',
}

export function normalizeImportQuestionType(questionType) {
  const key = String(questionType || '').trim()
  if (!key) return key
  return IMPORT_QUESTION_TYPE_ALIASES[key] || key
}

/** Image choice types — labels import; binaries stay builder-only. */
export const TIER_C_IMAGE = new Set(['image_choice_single', 'image_choice_multi'])

export const IMPORT_PENDING_STATUS = 'pending_review'

export function tierForQuestionType(questionType) {
  if (TIER_A_FULL.has(questionType)) return 'A'
  if (TIER_B_PARTIAL.has(questionType)) return 'B'
  return 'C'
}

export function isImportableQuestionType(questionType) {
  return TIER_A_FULL.has(questionType) || TIER_B_PARTIAL.has(questionType)
}
