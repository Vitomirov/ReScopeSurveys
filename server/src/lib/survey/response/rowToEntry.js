/** Map a Prisma Response row to the SPA/CSV entry shape. */
export function rowToEntry(row) {
  const payload = row.payload && typeof row.payload === 'object' ? row.payload : {}
  return {
    id:           row.id,
    surveyId:     row.surveyId,
    timestamp:    row.timestamp.toISOString(),
    status:       row.status,
    pageReached:  payload.pageReached ?? 0,
    responses:    payload.responses ?? {},
    companions:   payload.companions ?? {},
    terminatedBy: payload.terminatedBy ?? null,
    fingerprint:  payload.fingerprint ?? null,
    panelParams:  payload.panelParams && typeof payload.panelParams === 'object'
      ? payload.panelParams
      : {},
  }
}
