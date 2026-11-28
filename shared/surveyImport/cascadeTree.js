/**
 * Build cascade dropdown items from L1/L2/L3 spreadsheet rows.
 * Shared by builder paste and Excel/JSON survey import.
 */

/**
 * @param {{ l1: string, l2?: string, l3?: string }[]} rows
 * @param {(label: string, level: number, parentId: string|null) => object} makeItem
 * @param {object[]} [existingItems]
 * @param {boolean} [replaceExisting]
 */
export function buildTreeFromRows(rows, makeItem, existingItems = [], replaceExisting = false) {
  let items = replaceExisting ? [] : [...existingItems]

  const l1ByLabel = new Map()
  const l2ByKey = new Map()

  if (!replaceExisting) {
    items.filter(i => i.level === 0).forEach(i => l1ByLabel.set(i.label.toLowerCase(), i.id))
    items.filter(i => i.level === 1).forEach(i => {
      const parent = items.find(p => p.id === i.parentId)
      if (parent) l2ByKey.set(`${parent.id}|${i.label.toLowerCase()}`, i.id)
    })
  }

  for (const { l1, l2, l3 } of rows) {
    if (!l1) continue

    let l1Id = l1ByLabel.get(l1.toLowerCase())
    if (!l1Id) {
      const item = makeItem(l1, 0, null)
      items.push(item)
      l1Id = item.id
      l1ByLabel.set(l1.toLowerCase(), l1Id)
    }

    if (!l2) continue

    const l2Key = `${l1Id}|${l2.toLowerCase()}`
    let l2Id = l2ByKey.get(l2Key)
    if (!l2Id) {
      const item = makeItem(l2, 1, l1Id)
      items.push(item)
      l2Id = item.id
      l2ByKey.set(l2Key, l2Id)
    }

    if (!l3) continue

    const exists = items.some(
      i => i.level === 2 && i.parentId === l2Id && i.label.toLowerCase() === l3.toLowerCase()
    )
    if (!exists) items.push(makeItem(l3, 2, l2Id))
  }

  return items
}
