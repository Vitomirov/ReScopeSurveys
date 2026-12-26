/** Core panel keys in analyst-friendly order (matches Panel CORE_COLUMNS). */
export const ANALYST_CORE_EXPORT_KEYS = [
  'core:publicRespondentId',
  'core:firstName',
  'core:lastName',
  'core:email',
  'core:phone',
  'core:gender',
  'core:dateOfBirth',
  'core:age',
  'core:joinedAt',
]

export function questionHeaderLabel(q, index) {
  const text = (q.text || `Question ${index + 1}`).replace(/\s+/g, ' ').trim()
  return `Builder: ${text}`
}

export function builderQuestionHeaders(questions) {
  return (questions || []).map((q, i) => questionHeaderLabel(q, i))
}

export function builderFingerprintHeaders(fpCols) {
  return (fpCols || []).map((c) => `Builder: ${c.label}`)
}

/** Alphabetical within pass-through block only (block J). */
export function passThroughHeaders(panelKeys) {
  return (panelKeys || []).map((key) => `Pass-through: ${key}`)
}

export function passThroughCells(panelParams, panelKeys) {
  return (panelKeys || []).map((key) => panelParams?.[key] ?? '')
}

/**
 * Split combined export keys: profile (core + system) then joiner; core uses analyst order.
 */
export function partitionCombinedExportKeys(exportKeys) {
  const keys = exportKeys || []
  const corePresent = keys.filter((k) => k.startsWith('core:'))
  const system = keys.filter((k) => k.startsWith('system:'))
  const joiner = keys.filter((k) => k.startsWith('joiner:'))
  const coreOrdered = ANALYST_CORE_EXPORT_KEYS.filter((k) => corePresent.includes(k))
  const coreExtra = corePresent
    .filter((k) => !ANALYST_CORE_EXPORT_KEYS.includes(k))
    .sort((a, b) => a.localeCompare(b))
  return {
    profileKeys: [...coreOrdered, ...coreExtra, ...system],
    joinerKeys: joiner,
  }
}