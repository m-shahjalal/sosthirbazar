export interface TreeCategory {
  id: string
  name: string
  parentId: string | null
  sortOrder: number
}

export type TreeRow<T extends TreeCategory> = T & { depth: number }

const bySiblingOrder = (a: TreeCategory, b: TreeCategory) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)

/**
 * Parents first, each followed by its children (depth first). Siblings sort by position, then name, then id, so the
 * order is stable. A category whose parent is missing is shown at the top level instead of disappearing.
 */
export function categoryTree<T extends TreeCategory>(categories: readonly T[]): TreeRow<T>[] {
  const ids = new Set(categories.map((category) => category.id))
  const children = new Map<string | null, T[]>()
  for (const category of categories) {
    const key = category.parentId && ids.has(category.parentId) && category.parentId !== category.id ? category.parentId : null
    children.set(key, [...(children.get(key) ?? []), category])
  }
  const rows: TreeRow<T>[] = []
  const seen = new Set<string>()
  const visit = (parent: string | null, depth: number) => {
    for (const category of [...(children.get(parent) ?? [])].sort(bySiblingOrder)) {
      if (seen.has(category.id)) continue
      seen.add(category.id)
      rows.push({ ...category, depth })
      visit(category.id, depth + 1)
    }
  }
  visit(null, 0)
  return rows
}

/** New positions for the siblings of `id` after moving it one step; empty when it cannot move that way. */
export function moveWithinSiblings(categories: readonly TreeCategory[], id: string, offset: -1 | 1): { id: string; sortOrder: number }[] {
  const current = categories.find((category) => category.id === id)
  if (!current) return []
  const siblings = categories.filter((category) => category.parentId === current.parentId).sort(bySiblingOrder)
  const index = siblings.findIndex((category) => category.id === id)
  const other = siblings[index + offset]
  if (!other) return []
  const order = siblings.map((category) => category.id)
  order[index] = other.id
  order[index + offset] = id
  return order.flatMap((siblingId, position) => (siblings.find((category) => category.id === siblingId)?.sortOrder === position ? [] : [{ id: siblingId, sortOrder: position }]))
}
