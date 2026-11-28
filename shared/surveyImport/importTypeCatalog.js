/**
 * Survey import — question types, aliases, and authoring hints (workbook + text outline).
 * Runtime keys match builder QUESTION_TYPES (see src/utils/survey/questions/questionHelpers.js).
 */

import { TIER_A_FULL, TIER_B_PARTIAL, normalizeImportQuestionType } from './questionTiers.js'

export { normalizeImportQuestionType }

/** @typedef {{ questionType: string, tier: 'A'|'B', label: string, textOutline: string, workbook: string }} ImportTypeRef */

/** @type {ImportTypeRef[]} */
export const IMPORT_TYPE_REFERENCE = [
  {
    questionType: 'single_select',
    tier: 'A',
    label: 'Single select',
    textOutline: 'Stem, then () option lines. Blank line before next question.',
    workbook: 'itemType=question, questionType=single_select; options on Options sheet',
  },
  {
    questionType: 'multi_select',
    tier: 'A',
    label: 'Multi select',
    textOutline: '[] option lines and/or "select all that apply" in stem',
    workbook: 'questionType=multi_select; isExclusive=Y on option for "none of the above"',
  },
  {
    questionType: 'dropdown',
    tier: 'A',
    label: 'Dropdown',
    textOutline: '@dropdown stem then () options (same as single select)',
    workbook: 'questionType=dropdown + options sheet',
  },
  {
    questionType: 'open_text',
    tier: 'A',
    label: 'Open text',
    textOutline: 'One ____ = short text; multiple ____ = long text; stem-only = short text (warning)',
    workbook: 'questionType=open_text',
  },
  {
    questionType: 'matrix',
    tier: 'A',
    label: 'Matrix grid',
    textOutline: '@matrix stem, then row: and col: lines',
    workbook: 'questionType=matrix; prefer Matrix sheet (axis=row|col). Defaults if omitted.',
  },
  {
    questionType: 'page_break',
    tier: 'A',
    label: 'Page break',
    textOutline: '@page_break alone in a block',
    workbook: 'itemType=page_break (no questionType)',
  },
  {
    questionType: 'text_block',
    tier: 'A',
    label: 'Text block',
    textOutline: '@text_block Title optional — following lines = body',
    workbook: 'itemType=text_block; title + content columns',
  },
  {
    questionType: 'date',
    tier: 'A',
    label: 'Date',
    textOutline: '@date stem',
    workbook: 'questionType=date; Items dateFormat / minDate / maxDate',
  },
  {
    questionType: 'phone',
    tier: 'A',
    label: 'Phone',
    textOutline: '@phone stem',
    workbook: 'questionType=phone (no typeConfig — stem is enough)',
  },
  {
    questionType: 'nps',
    tier: 'A',
    label: 'NPS',
    textOutline: '@nps stem',
    workbook: 'questionType=nps; Items minLabel / maxLabel / instruction / showScore',
  },
  {
    questionType: 'slider',
    tier: 'A',
    label: 'Slider',
    textOutline: '@slider stem',
    workbook: 'questionType=slider; Items scaleMin / scaleMax / scaleStep / minLabel / maxLabel',
  },
  {
    questionType: 'star_rating',
    tier: 'A',
    label: 'Star rating',
    textOutline: '@star_rating stem',
    workbook: 'questionType=star_rating; Items stars / allowHalf / ratingIcon / minLabel / maxLabel',
  },
  {
    questionType: 'semantic_diff',
    tier: 'A',
    label: 'Semantic differential',
    textOutline: '@semantic_diff stem',
    workbook: 'questionType=semantic_diff; Matrix axis=pair + text/rightText',
  },
  {
    questionType: 'bipolar_matrix',
    tier: 'A',
    label: 'Bipolar matrix',
    textOutline: '@bipolar_matrix stem',
    workbook: 'questionType=bipolar_matrix; Matrix axis=row|left_col|right_col; optional leftLabel/rightLabel on Items',
  },
  {
    questionType: 'ranking',
    tier: 'A',
    label: 'Ranking',
    textOutline: '@ranking stem; () lines = rank items',
    workbook: 'questionType=ranking; Options sheet → ranking items',
  },
  {
    questionType: 'constant_sum',
    tier: 'A',
    label: 'Constant sum',
    textOutline: '@constant_sum stem; () lines = allocation items',
    workbook: 'questionType=constant_sum; Options sheet → sum items',
  },
  {
    questionType: 'card_sort',
    tier: 'A',
    label: 'Card sort',
    textOutline: '@card_sort stem; () lines = card labels',
    workbook: 'questionType=card_sort; Options sheet → cards (categories stay defaults)',
  },
  {
    questionType: 'maxdiff',
    tier: 'A',
    label: 'MaxDiff',
    textOutline: '@maxdiff stem; () lines = item labels',
    workbook: 'questionType=maxdiff; Options sheet → MaxDiff items',
  },
  {
    questionType: 'cascade',
    tier: 'A',
    label: 'Cascading dropdown',
    textOutline: '@cascade stem',
    workbook: 'questionType=cascade; Cascade sheet l1/l2/l3; optional Items level1Label…',
  },
  {
    questionType: 'textbox_list',
    tier: 'A',
    label: 'Textbox list',
    textOutline: '@textbox_list stem; () lines = row labels',
    workbook: 'questionType=textbox_list; Options sheet → row labels',
  },
  {
    questionType: 'image_choice_single',
    tier: 'A',
    label: 'Image choice (single)',
    textOutline: '@image_choice_single stem; () labels (images in builder)',
    workbook: 'questionType=image_choice_single; Options → labels; images in builder (no binary)',
  },
  {
    questionType: 'image_choice_multi',
    tier: 'A',
    label: 'Image choice (multi)',
    textOutline: '@image_choice_multi stem; () labels',
    workbook: 'questionType=image_choice_multi; Options → labels; isExclusive=Y supported',
  },
]

const TEXT_DIRECTIVE_TYPES = new Set([
  ...TIER_A_FULL,
  ...TIER_B_PARTIAL,
  'page_break',
  'text_block',
])

export function isKnownTextDirective(type) {
  const normalized = normalizeImportQuestionType(type)
  return TEXT_DIRECTIVE_TYPES.has(normalized)
    || normalized === 'page_break'
    || normalized === 'text_block'
}