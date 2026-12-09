/**
 * Since-last-export digest emails (download link or empty note).
 * Same render shape as authEmails — plain text + minimal HTML, no attachments.
 */
import { formatCollectionWindow } from '../../../../shared/exports/exportTimeZone.js'

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function exportDownloadLink(appUrl, surveyId, exportId) {
  const base = String(appUrl || '').replace(/\/$/, '')
  const qs = new URLSearchParams({
    surveyId: String(surveyId),
    exportId: String(exportId),
  })
  return `${base}/#/export-download?${qs.toString()}`
}

function manageExportLink(appUrl, surveyId) {
  const base = String(appUrl || '').replace(/\/$/, '')
  return `${base}/#/builder/${encodeURIComponent(String(surveyId))}?export=1`
}

function render({ heading, intro, cta, link, footer }) {
  const textParts = [heading, '', intro]
  if (cta && link) {
    textParts.push('', `${cta}:`, `<${link}>`)
  }
  textParts.push('', footer)
  const text = textParts.join('\n')

  const ctaHtml = cta && link
    ? `<p style="margin:0 0 20px">
  <a href="${escapeHtml(link)}" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">${escapeHtml(cta)}</a>
</p>
<p style="margin:0 0 8px;font-size:12px;color:#6b7280">If the button does not work, copy this link into your browser:</p>
<p style="margin:0 0 12px;font-size:12px;color:#6b7280;word-break:break-all">${escapeHtml(link)}</p>`
    : ''

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1f2937;line-height:1.5">
  <h2 style="font-size:18px;margin:0 0 12px">${escapeHtml(heading)}</h2>
  <p style="margin:0 0 16px">${escapeHtml(intro)}</p>
  ${ctaHtml}
  <p style="margin:0;font-size:12px;color:#6b7280">${escapeHtml(footer)}</p>
</div>`.trim()

  return { text, html }
}

export function exportDigestEmail({
  appUrl,
  surveyId,
  exportId,
  surveyTitle,
  newCount,
  callerName,
  totalResponses = null,
  collectionFrom = null,
  collectionTo = null,
  exportTimeZone = 'UTC',
  automated = false,
}) {
  const link = exportDownloadLink(appUrl, surveyId, exportId)
  const manageLink = manageExportLink(appUrl, surveyId)
  const title = surveyTitle || 'Survey'
  const n = Number(newCount) || 0
  const rowsLabel = n === 1 ? '1 new response' : `${n} new responses`
  const subject = `[ReScope] ${rowsLabel} — ${title}`

  const windowLine = formatCollectionWindow(collectionFrom, collectionTo, exportTimeZone)
  const totalLine = Number.isInteger(totalResponses) && totalResponses >= 0
    ? `Total responses to date: ${totalResponses}.`
    : null

  const introParts = [
    `Hi ${callerName || 'there'},`,
    `${rowsLabel} are ready in a CSV download.`,
    windowLine,
    totalLine,
  ].filter(Boolean)

  const footer = automated
    ? `Too frequent? Open Export Manager to switch delivery preset (Smart, Quiet Digest, or Instant): ${manageLink}`
    : `Manage export delivery: ${manageLink}`

  return {
    subject,
    ...render({
      heading: `${title} — ${rowsLabel}`,
      intro: introParts.join(' '),
      cta: 'Download CSV',
      link,
      footer,
    }),
  }
}

export function exportEmptyNoteEmail({ surveyTitle, callerName }) {
  const title = surveyTitle || 'Survey'
  return {
    subject: `${title}: no new responses since last export`,
    ...render({
      heading: `${title} — nothing new`,
      intro: `Hi ${callerName || 'there'}, there are no new responses since the last export for this survey.`,
      cta: null,
      link: null,
      footer: 'You will get a download link the next time new responses arrive and you run email export again.',
    }),
  }
}