/**
 * Panel redirect fields on survey.settings — validated on every persist.
 */
import { applyValidatedPanelRedirectSettings } from '../../../../../shared/panelRedirect.js'

export function mergeValidatedSurveySettings(settings) {
  if (!settings || typeof settings !== 'object') return { ok: true, settings: settings || {} }
  return applyValidatedPanelRedirectSettings(settings)
}