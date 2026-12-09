/** Stash builder state so #/preview opens unsaved edits in a new tab. */

function storageKey(surveyId) {
  return `rescope:builder-preview:${surveyId}`
}

export function stashPreviewSnapshot(surveyId, { survey, items }) {
  if (!surveyId || !survey) return
  try {
    sessionStorage.setItem(storageKey(surveyId), JSON.stringify({
      survey,
      items: items || [],
      savedAt: Date.now(),
    }))
  } catch {
    /* private mode / quota */
  }
}

export function readPreviewSnapshot(surveyId) {
  if (!surveyId) return null
  try {
    const raw = sessionStorage.getItem(storageKey(surveyId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.survey || parsed.survey.id !== surveyId) return null
    return { survey: parsed.survey, items: parsed.items || [] }
  } catch {
    return null
  }
}