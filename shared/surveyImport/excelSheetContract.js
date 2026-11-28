/**
 * Excel import sheet contracts + type mapper groups (post Phase 7).
 * Tier membership: questionTiers.js (all importable types are Tier A).
 */

/** Workbook sheets. */
export const EXCEL_SHEETS = Object.freeze({
  required: Object.freeze(['Survey', 'Items', 'Options']),
  optional: Object.freeze(['Logic', 'Matrix', 'Cascade']),
  reference: Object.freeze(['README', 'Authoring', 'QuestionTypes']),
  planned: Object.freeze([]),
})

/**
 * Explicit non-goals for Excel (survey structure only).
 * Expand only with an explicit product decision.
 */
export const EXCEL_IMPORT_NON_GOALS = Object.freeze([
  'binary_images',
  'full_piping_graphs',
  'full_visibility_graphs',
  'termination_block_multi_condition_graphs',
  'respondent_answers',
])

/** Options → list configs. */
export const PHASE1_LIST_TYPES = Object.freeze([
  'ranking',
  'constant_sum',
  'maxdiff',
  'textbox_list',
  'card_sort',
])

/** Matrix / semanticPairs → grid configs. */
export const PHASE2_GRID_TYPES = Object.freeze([
  'bipolar_matrix',
  'semantic_diff',
])

/** Items typeConfig (phone needs no fields). */
export const PHASE3_CONFIG_TYPES = Object.freeze([
  'slider',
  'nps',
  'star_rating',
  'date',
  'phone',
])

/** Cascade sheet → cascadeConfig.items. */
export const PHASE4_CASCADE_TYPES = Object.freeze(['cascade'])

/** Options → image option labels (no binaries). */
export const PHASE6_IMAGE_TYPES = Object.freeze([
  'image_choice_single',
  'image_choice_multi',
])

/**
 * Matrix sheet axes.
 * - row | col | column → matrix grid
 * - left_col | right_col → bipolar sides (with row)
 * - pair → semantic_diff (text + rightText)
 */
export const MATRIX_AXES_ALL = Object.freeze([
  'row',
  'col',
  'column',
  'left_col',
  'right_col',
  'pair',
])
