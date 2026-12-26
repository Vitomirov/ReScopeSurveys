export const EXPORT_COPY = {
  customAutoExportUpsell:
    'Custom quiet and max-wait schedules are enabled by your contract. Contact support@rescopesurveys.com.',
  autoExportRecipientsHint:
    'Choose who receives each automated CSV email. If none are selected, the survey creator is notified. Everyone gets the same download link.',
  autoExportRecipientsLoading: 'Loading team members…',
  autoExportNoEmail: 'No email on file',
  panelCombinedIntro:
    'Add current Panel account, joiner, and system fields for one panel. Values reflect the profile today, not when the response was submitted.',
  panelCombinedPersonalData:
    'This download includes personal data (name, email, phone, date of birth). Use only for authorized analysis.',
  panelCombinedCap: (cap) =>
    `Combined export supports up to ${cap.toLocaleString()} filtered responses. Narrow your filters to continue.`,
  panelCombinedSelectPanel: 'Select a panel',
  panelCombinedLoadingPanels: 'Loading panels…',
  panelCombinedDownload: 'Download CSV with Panel data',
  panelCombinedNeedPanel: 'Choose a panel to include Panel data.',
  includePassThroughUrlParams:
    'Include invitation URL parameters (Pass-through: columns at the end of the file). Off by default for analyst-friendly exports.',
}