import { and, asc, eq, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { categories, products, storefrontProducts } from "../../../database/schema"

/**
 * What the shop window shows. A product is visible when it is published, active, in an active category and has a live
 * variant (the same rule as the catalog listing). A category is visible when it and every ancestor are active and it, or
 * a descendant, has a visible product. Counts are derived on demand and never stored (constitution I).
 */

export interface CategoryNodeRow {
  id: string
  parentId: string | null
  slug: string
  name: string
  nameEn: string | null
  coverImage: string | null
  showInMenu: boolean
  sortOrder: number
  status: "active" | "archived"
}

export async function readCategoryRows(db: Db): Promise<CategoryNodeRow[]> {
  return db
    .select({
      id: categories.id,
      parentId: categories.parentId,
      slug: categories.slug,
      name: categories.name,
      nameEn: categories.nameEn,
      coverImage: categories.coverImage,
      showInMenu: categories.showInMenu,
      sortOrder: categories.sortOrder,
      status: categories.status,
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name))
}

/** SQL: the product (alias `p`) is visible in the shop. */
export const visibleProductExists = sql`exists (select 1 from storefront_products sp join categories c on c.id = p.category_id where sp.product_id = p.id and sp.status = 'published' and p.status = 'active' and c.status = 'active' and exists (select 1 from variants v where v.product_id = p.id and v.status = 'active'))`

/** Visible products per category id (only that category, descendants not included). */
export async function ownVisibleCounts(db: Db): Promise<Map<string, number>> {
  const rows = await db
    .select({ categoryId: products.categoryId, count: sql<number>`count(*)`.mapWith(Number) })
    .from(products)
    .innerJoin(storefrontProducts, eq(storefrontProducts.productId, products.id))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(
      and(
        eq(storefrontProducts.status, "published"),
        eq(products.status, "active"),
        eq(categories.status, "active"),
        sql`exists (select 1 from variants v where v.product_id = products.id and v.status = 'active')`,
      ),
    )
    .groupBy(products.categoryId)
  return new Map(rows.map((row) => [row.categoryId, row.count]))
}

export interface CategoryIndex {
  byId: Map<string, CategoryNodeRow>
  children: Map<string | null, CategoryNodeRow[]>
  /** `a/b/c`: the slugs from the top level down to the category. */
  pathOf: (id: string) => string
  /** The category and every ancestor are active. */
  isLive: (id: string) => boolean
  /** Visible products of the category and all its descendants (0 for a category that is not live). */
  count: (id: string) => number
}

/** Builds the lookups over a flat list. Defensive about cycles (a broken parent chain stops at 4 hops). */
export function indexCategories(rows: readonly CategoryNodeRow[], own: ReadonlyMap<string, number>): CategoryIndex {
  const byId = new Map(rows.map((row) => [row.id, row]))
  const children = new Map<string | null, CategoryNodeRow[]>()
  for (const row of rows) {
    const key = row.parentId && byId.has(row.parentId) ? row.parentId : null
    children.set(key, [...(children.get(key) ?? []), row])
  }
  const chain = (id: string): CategoryNodeRow[] => {
    const out: CategoryNodeRow[] = []
    let current = byId.get(id)
    while (current && out.length < 4) {
      out.unshift(current)
      current = current.parentId ? byId.get(current.parentId) : undefined
    }
    return out
  }
  const pathOf = (id: string) => chain(id).map((row) => row.slug).join("/")
  const isLive = (id: string) => chain(id).length > 0 && chain(id).every((row) => row.status === "active")
  const totals = new Map<string, number>()
  const total = (id: string, depth = 0): number => {
    const known = totals.get(id)
    if (known !== undefined) return known
    const value = depth > 4 || !isLive(id) ? 0 : (own.get(id) ?? 0) + (children.get(id) ?? []).reduce((sum, child) => sum + total(child.id, depth + 1), 0)
    totals.set(id, value)
    return value
  }
  return { byId, children, pathOf, isLive, count: (id) => total(id) }
}
