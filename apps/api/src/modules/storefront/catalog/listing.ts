/** Pure helpers of the storefront product listing. */

/** The id and every descendant id of a category, from a parent -> children lookup. Stops at 6 levels, so a broken parent chain cannot loop. */
export function descendantIds(children: ReadonlyMap<string | null, readonly { id: string }[]>, rootId: string): string[] {
  const out = [rootId]
  let level = [rootId]
  for (let depth = 0; depth < 6 && level.length > 0; depth++) {
    const next: string[] = []
    for (const id of level) for (const child of children.get(id) ?? []) if (!out.includes(child.id)) {
          out.push(child.id)
          next.push(child.id)
        }
    level = next
  }
  return out
}

/** Number of pages for `total` rows; at least 1 so an empty list still has a first page. */
export const pageCount = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize))
