/** Canonical survey defaults — single source for builder, taker, and initial state. */

export const DEFAULT_SURVEY_TITLE = 'Untitled Survey'
export const DEFAULT_START_BUTTON_TEXT = 'Start Survey'
export const DEFAULT_DATE_FORMAT = 'DD/MM/YYYY'

export const DEFAULT_SCREEN_MESSAGES = {
  completeTitle:    'Survey Complete',
  terminateTitle:   'Thank you for your time.',
  terminateMessage: 'Unfortunately, you do not qualify for this survey.',
  closedTitle:      'This survey is now closed.',
  closedMessage:    'Thank you for your interest. This survey is no longer accepting responses.',
  redirectTitle:    'Thank you for your responses.',
  redirectMessage:  'This survey is now complete. The next step has been opened in a new browser tab.',
}

/** Empty = keep in-app end screens; set URL to return respondents to a panel platform. */
export const DEFAULT_PANEL_REDIRECT_URLS = {
  completeRedirectUrl: '',
  terminateRedirectUrl: '',
  quotaFullRedirectUrl: '',
  maxCompletes: null,
}
