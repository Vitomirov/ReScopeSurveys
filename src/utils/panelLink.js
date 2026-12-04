/** Local panel handoff. Absent in production builds until a panel URL is set. */
export function panelStartUrl() {
  const base = import.meta.env.VITE_PANEL_URL
  if (!base) return null
  return `${String(base).replace(/\/$/, '')}/api/auth/builder/start`
}

/** Builder is always on; panel is optional. Legacy `panel` reads as both. */
export function grantIncludesPanel(grant) {
  return grant === 'both' || grant === 'panel'
}

export function productGrantLabel(grant) {
  return grantIncludesPanel(grant) ? 'Builder and panel' : 'Builder'
}
