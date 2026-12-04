import { asc, eq, inArray, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { collections, menuItems, type MenuLinkType, type MenuPageKey, products, storefrontProducts } from "../../../database/schema"
import { dhakaDate } from "../../../lib/time"
import { type CategoryIndex, indexCategories, ownVisibleCounts, readCategoryRows } from "../../storefront/catalog/visibility"
import { type MenuWarning, PAGE_HREF } from "./validation"

interface Resolved {
  href: string | null
  /** Admin label of the target, for the picker row. */
  targetLabel: string | null
  warnings: MenuWarning[]
}

export interface ItemRow {
  id: string
  parentId: string | null
  sortOrder: number
  labelBn: string
  labelEn: string | null
  badgeBn: string | null
  badgeEn: string | null
  linkType: MenuLinkType
  collectionId: string | null
  categoryId: string | null
  productId: string | null
  pageKey: MenuPageKey | null
  url: string | null
  isVisible: boolean
  showInBottomNav: boolean
}

export async function readItems(db: Db, menuId: string): Promise<ItemRow[]> {
  return db
    .select({
      id: menuItems.id,
      parentId: menuItems.parentId,
      sortOrder: menuItems.sortOrder,
      labelBn: menuItems.labelBn,
      labelEn: menuItems.labelEn,
      badgeBn: menuItems.badgeBn,
      badgeEn: menuItems.badgeEn,
      linkType: menuItems.linkType,
      collectionId: menuItems.collectionId,
      categoryId: menuItems.categoryId,
      productId: menuItems.productId,
      pageKey: menuItems.pageKey,
      url: menuItems.url,
      isVisible: menuItems.isVisible,
      showInBottomNav: menuItems.showInBottomNav,
    })
    .from(menuItems)
    .where(eq(menuItems.menuId, menuId))
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt))
}

/** Looks up every target of the rows once and answers per item. */
export async function resolveTargets(db: Db, rows: readonly ItemRow[], today: string = dhakaDate()): Promise<Map<string, Resolved>> {
  const collectionIds = [...new Set(rows.flatMap((row) => (row.collectionId ? [row.collectionId] : [])))]
  const productIds = [...new Set(rows.flatMap((row) => (row.productId ? [row.productId] : [])))]
  const needsCategories = rows.some((row) => row.categoryId)

  const [collectionRows, productRows, index] = await Promise.all([
    collectionIds.length
      ? db
          .select({ id: collections.id, slug: collections.slug, titleBn: collections.titleBn, status: collections.status, startsOn: collections.startsOn, endsOn: collections.endsOn })
          .from(collections)
          .where(inArray(collections.id, collectionIds))
      : Promise.resolve([]),
    productIds.length
      ? db
          .select({
            id: products.id,
            name: products.name,
            slug: storefrontProducts.slug,
            published: sql<number>`(${storefrontProducts.status} = 'published' and ${products.status} = 'active' and exists (select 1 from categories c where c.id = ${products.categoryId} and c.status = 'active') and exists (select 1 from variants v where v.product_id = ${products.id} and v.status = 'active'))`.mapWith(Number),
          })
          .from(products)
          .leftJoin(storefrontProducts, eq(storefrontProducts.productId, products.id))
          .where(inArray(products.id, productIds))
      : Promise.resolve([]),
    needsCategories ? readCategoryRows(db).then(async (categoryRows) => indexCategories(categoryRows, await ownVisibleCounts(db))) : Promise.resolve<CategoryIndex | null>(null),
  ])
  const collectionById = new Map(collectionRows.map((row) => [row.id, row]))
  const productById = new Map(productRows.map((row) => [row.id, row]))

  const out = new Map<string, Resolved>()
  for (const row of rows) {
    const warnings: MenuWarning[] = []
    let href: string | null = null
    let targetLabel: string | null = null
    switch (row.linkType) {
      case "page":
        href = row.pageKey ? PAGE_HREF[row.pageKey] : null
        break
      case "url":
        href = row.url
        targetLabel = row.url
        break
      case "category": {
        const category = row.categoryId ? index?.byId.get(row.categoryId) : undefined
        if (!category || !index) {
          warnings.push("TARGET_MISSING")
          break
        }
        targetLabel = category.name
        href = `/products?category=${category.slug}`
        if (!index.isLive(category.id)) warnings.push("TARGET_HIDDEN")
        else if (index.count(category.id) === 0) warnings.push("TARGET_EMPTY")
        break
      }
      case "product": {
        const product = row.productId ? productById.get(row.productId) : undefined
        if (!product) {
          warnings.push("TARGET_MISSING")
          break
        }
        targetLabel = product.name
        href = product.slug ? `/product/${product.slug}` : null
        if (!product.published) warnings.push("TARGET_HIDDEN")
        break
      }
      case "collection": {
        const collection = row.collectionId ? collectionById.get(row.collectionId) : undefined
        if (!collection) {
          warnings.push("TARGET_MISSING")
          break
        }
        targetLabel = collection.titleBn
        href = `/collections/${collection.slug}`
        if (collection.status !== "active") warnings.push("TARGET_HIDDEN")
        else if ((collection.startsOn && collection.startsOn > today) || (collection.endsOn && collection.endsOn < today)) warnings.push("TARGET_SCHEDULED_OUT")
        break
      }
    }
    out.set(row.id, { href, targetLabel, warnings })
  }
  return out
}

/* ------------------------------------------------------------------ Admin reads and writes */
