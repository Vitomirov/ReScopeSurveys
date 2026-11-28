/** Split clipboard / textarea text into non-empty trimmed lines. */
export function parsePasteLines(text) {
  return text.split('\n').map(l => l.trim()).filter(Boolean)
}

/** Collect an item id and all descendant ids (up to 3 levels). */
export function collectDescendantIds(items, rootId) {
  const toDelete = new Set([rootId])
  for (let pass = 0; pass < 2; pass++) {
    items.forEach(i => {
      if (toDelete.has(i.parentId)) toDelete.add(i.id)
    })
  }
  return toDelete
}

/** Remove items at a level under a parent; level-1 removals include descendants. */
export function removeLevelItems(items, level, parentId) {
  if (level === 0) {
    const toDelete = new Set()
    items.filter(i => i.level === 0).forEach(i => {
      collectDescendantIds(items, i.id).forEach(id => toDelete.add(id))
    })
    return items.filter(i => !toDelete.has(i.id))
  }

  if (level === 1) {
    const toDelete = new Set()
    items.filter(i => i.level === 1 && i.parentId === parentId).forEach(i => {
      collectDescendantIds(items, i.id).forEach(id => toDelete.add(id))
    })
    return items.filter(i => !toDelete.has(i.id))
  }

  return items.filter(i => !(i.level === 2 && i.parentId === parentId))
}

/**
 * Add pasted labels at a single cascade level.
 * @param {Function} makeItem - (label, level, parentId) => item
 */
export function bulkAddLevelItems(existingItems, labels, level, parentId, replaceExisting, makeItem) {
  let items = [...existingItems]
  if (replaceExisting) items = removeLevelItems(items, level, parentId)
  const newItems = labels.map(label => makeItem(label, level, parentId))
  return [...items, ...newItems]
}

/** Parse spreadsheet-style rows: tab- or comma-separated L1, L2, L3. */
export function parseTreePaste(text) {
  return parsePasteLines(text).map(line => {
    const sep = line.includes('\t') ? '\t' : ','
    const parts = line.split(sep).map(p => p.trim())
    return { l1: parts[0] || '', l2: parts[1] || '', l3: parts[2] || '' }
  })
}

export { buildTreeFromRows } from '@shared/surveyImport/cascadeTree.js'
