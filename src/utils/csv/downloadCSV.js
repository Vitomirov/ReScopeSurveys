/** Trigger browser download of CSV content or an existing Blob. */
export function downloadCSV(content, filename) {
  const blob = content instanceof Blob
    ? content
    : new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
