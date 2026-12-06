/**
 * Who may trigger since-last-export email for a survey.
 * Admins and the survey creator always may; otherwise userId must be listed
 * in survey.settings.exportCallers. Empty/missing allowlist → admin+creator only.
 */
export function canCallEmailExport({
  userId,
  role,
  createdById = null,
  exportCallers = null,
} = {}) {
  if (!userId) return false
  if (role === 'admin') return true
  if (createdById && createdById === userId) return true
  const list = Array.isArray(exportCallers) ? exportCallers : []
  return list.includes(userId)
}

export function normalizeExportCallers(value) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(id => typeof id === 'string' && id.length > 0))]
}
