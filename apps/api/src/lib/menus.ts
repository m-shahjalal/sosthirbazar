import { z } from "@hono/zod-openapi"
import type { D1Database } from "@cloudflare/workers-types"
import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import type { Db } from "../database/client"
import { rawBatchItem } from "../database/raw-batch"
import { categories, collections, menuHandles, menuItems, menuLinkTypes, menuPageKeys, menus, products, storefrontProducts, type MenuHandle, type MenuLinkType, type MenuPageKey } from "../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "./app-errors"
import { dhakaDate, nowIso } from "./time"
import { indexCategories, ownVisibleCounts, readCategoryRows, type CategoryIndex } from "./visibility"

/**
 * Navigation menus (`main` and `footer`): a tree of at most 3 levels. The admin saves a whole tree at once, guarded by the
 * `updated_at` of the menu (`baseUpdatedAt`); the storefront reads it with every target resolved at render time, so an item
 * whose target is gone, hidden, empty or out of its schedule simply does not show (and the admin sees a warning on it).
 */

export const MENU_LIMITS = { depth: 3, items: 60, mainTopLevel: 8, label: 40, badge: 12, title: 60 } as const

/** Where each static page lives on the storefront. */
export const PAGE_HREF: Record<MenuPageKey, string> = {
  contact: "/contact",
  delivery_policy: "/policies/delivery",
  return_policy: "/policies/return",
  track: "/track",
}

export type MenuWarning = "TARGET_MISSING" | "TARGET_HIDDEN" | "TARGET_EMPTY" | "TARGET_SCHEDULED_OUT"

/* ------------------------------------------------------------------ Input */

const text = (max: number) => z.string().trim().max(max)
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional()

export interface MenuItemInput {
  id?: string | undefined
  labelBn: string
  labelEn?: string | null | undefined
  badgeBn?: string | null | undefined
  badgeEn?: string | null | undefined
  linkType: MenuLinkType
  /** Collection, category or product id. */
  targetId?: string | null | undefined
  pageKey?: MenuPageKey | null | undefined
  url?: string | null | undefined
  isVisible: boolean
  showInBottomNav: boolean
  children: MenuItemInput[]
}

export const menuItemInputSchema: z.ZodType<MenuItemInput> = z.lazy(() =>
  z.object({
    id: z.string().min(1).max(64).optional(),
    labelBn: text(MENU_LIMITS.label).min(1),
    labelEn: optionalText(MENU_LIMITS.label),
    badgeBn: optionalText(MENU_LIMITS.badge),
    badgeEn: optionalText(MENU_LIMITS.badge),
    linkType: z.enum(menuLinkTypes),
    targetId: z.string().min(1).max(64).nullable().optional(),
    pageKey: z.enum(menuPageKeys).nullable().optional(),
    url: z.string().trim().max(300).nullable().optional(),
    isVisible: z.boolean(),
    showInBottomNav: z.boolean(),
    children: z.array(menuItemInputSchema).max(MENU_LIMITS.items),
  }),
)

export const saveMenuSchema = z.object({
  baseUpdatedAt: z.string().min(1),
  title: text(MENU_LIMITS.title).min(1).optional(),
  items: z.array(menuItemInputSchema).max(MENU_LIMITS.items),
})

export const handleSchema = z.enum(menuHandles)

/* ------------------------------------------------------------------ Validation */

const blank = (value: string | null | undefined) => (value === undefined || value === null || value.trim() === "" ? null : value.trim())

/** A path on this site or an https URL. Never `//host`, `javascript:` or `http:`. */
export const isSafeUrl = (value: string) => value.length <= 300 && ((value.startsWith("/") && !value.startsWith("//")) || value.startsWith("https://"))

/** The link column that must be set for a type, and nothing else. */
function linkProblem(item: MenuItemInput): string | null {
  const target = blank(item.targetId)
  const page = item.pageKey ?? null
  const url = blank(item.url)
  switch (item.linkType) {
    case "collection":
    case "category":
    case "product":
      return target && !page && !url ? null : `A ${item.linkType} link needs a target and nothing else`
    case "page":
      return page && !target && !url ? null : "A page link needs a page and nothing else"
    case "url":
      return url && isSafeUrl(url) && !target && !page ? null : "A URL link needs a path on this site or an https address"
  }
}

export interface FlatMenuItem {
  item: MenuItemInput
  parentIndex: number | null
  depth: number
  sort: number
}

export function flattenInput(items: readonly MenuItemInput[]): FlatMenuItem[] {
  const out: FlatMenuItem[] = []
  const walk = (list: readonly MenuItemInput[], parentIndex: number | null, depth: number) => {
    list.forEach((item, sort) => {
      const index = out.length
      out.push({ item, parentIndex, depth, sort })
      walk(item.children, index, depth + 1)
    })
  }
  walk(items, null, 1)
  return out
}

/** Throws a 400 with a stable code for the first rule the tree breaks. */
export function validateMenuTree(handle: MenuHandle, items: readonly MenuItemInput[]): FlatMenuItem[] {
  const flat = flattenInput(items)
  if (flat.length > MENU_LIMITS.items) throw new BadRequestError(`A menu has at most ${MENU_LIMITS.items} items`, "MENU_TOO_MANY_ITEMS")
  if (flat.some((entry) => entry.depth > MENU_LIMITS.depth)) throw new BadRequestError(`A menu has at most ${MENU_LIMITS.depth} levels`, "MENU_TOO_DEEP")
  if (handle === "main" && items.length > MENU_LIMITS.mainTopLevel) {
    throw new BadRequestError(`The main menu has at most ${MENU_LIMITS.mainTopLevel} top level items`, "MENU_TOO_MANY_TOP")
  }
  const bottom = flat.filter((entry) => entry.item.showInBottomNav)
  if (bottom.length > 1) throw new BadRequestError("Only one item can be the bottom navigation item", "MENU_BOTTOM_NAV_LIMIT")
  if (bottom.length === 1 && handle !== "main") throw new BadRequestError("Only the main menu has a bottom navigation item", "MENU_BOTTOM_NAV_LIMIT")
  const seen = new Set<string>()
  for (const [position, { item }] of flat.entries()) {
    if (item.id) {
      if (seen.has(item.id)) throw new BadRequestError("Two items have the same id", "MENU_DUPLICATE_ID", { itemIndex: position })
      seen.add(item.id)
    }
    const problem = linkProblem(item)
    if (problem) throw new BadRequestError(problem, "BAD_REQUEST", { itemIndex: position })
  }
  return flat
}

/* ------------------------------------------------------------------ Resolution of targets */

interface Resolved {
  href: string | null
  /** Admin label of the target, for the picker row. */
  targetLabel: string | null
  warnings: MenuWarning[]
}

interface ItemRow {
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

async function readItems(db: Db, menuId: string): Promise<ItemRow[]> {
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
        href = `/c/${index.pathOf(category.id)}`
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

export interface AdminMenuItem {
  id: string
  labelBn: string
  labelEn: string | null
  badgeBn: string | null
  badgeEn: string | null
  linkType: MenuLinkType
  target: { id: string; label: string } | { pageKey: MenuPageKey } | { url: string }
  isVisible: boolean
  showInBottomNav: boolean
  warnings: MenuWarning[]
  children: AdminMenuItem[]
}

async function menuByHandle(db: Db, handle: MenuHandle) {
  const menu = await db.select({ id: menus.id, handle: menus.handle, title: menus.title, updatedAt: menus.updatedAt }).from(menus).where(eq(menus.handle, handle)).get()
  if (!menu) throw new NotFoundError("Menu not found")
  return menu
}

function nest<T extends { id: string; parentId: string | null }, R>(rows: readonly T[], make: (row: T, children: R[]) => R): R[] {
  const byParent = new Map<string | null, T[]>()
  for (const row of rows) byParent.set(row.parentId, [...(byParent.get(row.parentId) ?? []), row])
  const build = (parent: string | null, depth: number): R[] => (depth > MENU_LIMITS.depth ? [] : (byParent.get(parent) ?? []).map((row) => make(row, build(row.id, depth + 1))))
  return build(null, 1)
}

export async function readAdminMenu(db: Db, handle: MenuHandle) {
  const menu = await menuByHandle(db, handle)
  const rows = await readItems(db, menu.id)
  const resolved = await resolveTargets(db, rows)
  const items = nest<ItemRow, AdminMenuItem>(rows, (row, children) => {
    const info = resolved.get(row.id)
    const targetId = row.collectionId ?? row.categoryId ?? row.productId
    const target: AdminMenuItem["target"] =
      row.linkType === "page" && row.pageKey ? { pageKey: row.pageKey } : row.linkType === "url" ? { url: row.url ?? "" } : { id: targetId ?? "", label: info?.targetLabel ?? "" }
    return {
      id: row.id,
      labelBn: row.labelBn,
      labelEn: row.labelEn,
      badgeBn: row.badgeBn,
      badgeEn: row.badgeEn,
      linkType: row.linkType,
      target,
      isVisible: row.isVisible,
      showInBottomNav: row.showInBottomNav,
      warnings: info?.warnings ?? [],
      children,
    }
  })
  return { id: menu.id, handle: menu.handle, title: menu.title, updatedAt: menu.updatedAt, items }
}

export async function listAdminMenus(db: Db) {
  const rows = await db
    .select({ id: menus.id, handle: menus.handle, title: menus.title, updatedAt: menus.updatedAt, itemCount: sql<number>`(select count(*) from menu_items i where i.menu_id = ${menus.id})`.mapWith(Number) })
    .from(menus)
    .orderBy(asc(menus.handle))
  return rows
}

/** Checks that every target id exists and that a collection, category or product link points at the right table. */
async function assertTargetsExist(db: Db, flat: readonly FlatMenuItem[]) {
  const ids = (type: MenuLinkType) => [...new Set(flat.flatMap(({ item }) => (item.linkType === type && item.targetId ? [item.targetId] : [])))]
  const check = async (type: MenuLinkType, table: "collections" | "categories" | "products") => {
    const wanted = ids(type)
    if (wanted.length === 0) return
    const found =
      table === "collections"
        ? await db.select({ id: collections.id }).from(collections).where(inArray(collections.id, wanted))
        : table === "categories"
          ? await db.select({ id: categories.id }).from(categories).where(inArray(categories.id, wanted))
          : await db.select({ id: products.id }).from(products).where(inArray(products.id, wanted))
    const have = new Set(found.map((row) => row.id))
    const missing = flat.findIndex(({ item }) => item.linkType === type && item.targetId && !have.has(item.targetId))
    if (missing >= 0) throw new BadRequestError("A link points at something that does not exist", "MENU_TARGET_MISSING", { itemIndex: missing })
  }
  await Promise.all([check("collection", "collections"), check("category", "categories"), check("product", "products")])
}

export async function saveMenu(db: Db, d1: D1Database, handle: MenuHandle, body: z.infer<typeof saveMenuSchema>) {
  const menu = await menuByHandle(db, handle)
  if (menu.updatedAt !== body.baseUpdatedAt) throw new ConflictError("The menu was changed by someone else. Reload it and apply your change again.", "STALE_MENU", { updatedAt: menu.updatedAt })
  const flat = validateMenuTree(handle, body.items)
  await assertTargetsExist(db, flat)

  const existing = await db.select({ id: menuItems.id, createdAt: menuItems.createdAt }).from(menuItems).where(eq(menuItems.menuId, menu.id))
  const created = new Map(existing.map((row) => [row.id, row.createdAt]))
  // A sent id is kept only when it is an item of this very menu; anything else is a new item.
  const ids = flat.map(({ item }) => (item.id && created.has(item.id) ? item.id : crypto.randomUUID()))

  const token = nowIso()
  const guard = sql`exists (select 1 from menus where id = ${menu.id} and updated_at = ${token})`
  const stamp = nowIso()
  const statements: BatchItem<"sqlite">[] = [
    db
      .update(menus)
      .set({ updatedAt: token, ...(body.title ? { title: body.title } : {}) })
      .where(and(eq(menus.id, menu.id), eq(menus.updatedAt, body.baseUpdatedAt))),
    rawBatchItem(d1, sql`delete from menu_items where menu_id = ${menu.id} and ${guard}`),
  ]
  // Parents come before their children (flat order is depth first), so the depth triggers see a consistent tree.
  flat.forEach(({ item, parentIndex, sort }, index) => {
    const parent = parentIndex === null ? null : (ids[parentIndex] ?? null)
    statements.push(
      rawBatchItem(
        d1,
        sql`insert into menu_items (id, menu_id, parent_id, sort_order, label_bn, label_en, badge_bn, badge_en, link_type, collection_id, category_id, product_id, page_key, url, is_visible, show_in_bottom_nav, created_at, updated_at)
          select ${ids[index]}, ${menu.id}, ${parent}, ${sort}, ${item.labelBn.trim()}, ${blank(item.labelEn)}, ${blank(item.badgeBn)}, ${blank(item.badgeEn)}, ${item.linkType},
            ${item.linkType === "collection" ? blank(item.targetId) : null}, ${item.linkType === "category" ? blank(item.targetId) : null}, ${item.linkType === "product" ? blank(item.targetId) : null},
            ${item.linkType === "page" ? (item.pageKey ?? null) : null}, ${item.linkType === "url" ? blank(item.url) : null}, ${item.isVisible ? 1 : 0}, ${item.showInBottomNav ? 1 : 0},
            ${created.get(ids[index] ?? "") ?? stamp}, ${stamp}
          where ${guard}`,
      ),
    )
  })

  try {
    await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: Error }).cause?.message ?? ""}` : String(error)
    // Diagnose from the data, not from the text: the tree was validated, so a trigger firing means a concurrent change.
    const current = await menuByHandle(db, handle)
    if (current.updatedAt !== body.baseUpdatedAt) throw new ConflictError("The menu was changed by someone else. Reload it and apply your change again.", "STALE_MENU", { updatedAt: current.updatedAt })
    if (/MENU_TOO_DEEP/.test(message)) throw new BadRequestError(`A menu has at most ${MENU_LIMITS.depth} levels`, "MENU_TOO_DEEP")
    if (/FOREIGN KEY/i.test(message)) throw new BadRequestError("A link points at something that does not exist", "MENU_TARGET_MISSING")
    throw error
  }
  const saved = await menuByHandle(db, handle)
  // The guarded statements do nothing when someone else saved between the check and the write.
  if (saved.updatedAt !== token) throw new ConflictError("The menu was changed by someone else. Reload it and apply your change again.", "STALE_MENU", { updatedAt: saved.updatedAt })
  return readAdminMenu(db, handle)
}

/** Picker search for a link target: collections, categories and products by name, 20 at most. */
export async function searchLinkTargets(db: Db, type: "collection" | "category" | "product", query: string) {
  const q = query.trim()
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  const escaped = (column: Parameters<typeof like>[0]) => sql`${column} like ${pattern} escape '\\'`
  if (type === "category") {
    const rows = await db
      .select({ id: categories.id, name: categories.name, nameEn: categories.nameEn, parentId: categories.parentId })
      .from(categories)
      .where(q ? or(escaped(categories.name), escaped(categories.nameEn), escaped(categories.slug)) : undefined)
      .orderBy(asc(categories.name))
      .limit(20)
    return rows.map((row) => ({ id: row.id, label: row.name }))
  }
  if (type === "collection") {
    const rows = await db
      .select({ id: collections.id, label: collections.titleBn })
      .from(collections)
      .where(q ? or(escaped(collections.titleBn), escaped(collections.titleEn), escaped(collections.slug)) : undefined)
      .orderBy(asc(collections.titleBn))
      .limit(20)
    return rows
  }
  const rows = await db
    .select({ id: products.id, label: products.name })
    .from(products)
    .where(q ? escaped(products.name) : undefined)
    .orderBy(asc(products.name))
    .limit(20)
  return rows
}

/* ------------------------------------------------------------------ Storefront read */

export interface PublicMenuItem {
  id: string
  label: { bn: string; en: string | null }
  badge: { bn: string; en: string | null } | null
  href: string
  linkType: MenuLinkType
  showInBottomNav: boolean
  children: PublicMenuItem[]
}

/** The visible, resolvable part of the menu. An omitted item takes its subtree with it. */
export async function readPublicMenu(db: Db, handle: MenuHandle): Promise<{ handle: MenuHandle; items: PublicMenuItem[]; collectionIds: string[] }> {
  const menu = await menuByHandle(db, handle)
  const rows = await readItems(db, menu.id)
  const resolved = await resolveTargets(db, rows)
  const items = nest<ItemRow, PublicMenuItem | null>(rows, (row, children) => {
    const info = resolved.get(row.id)
    if (!row.isVisible || !info || info.warnings.length > 0 || !info.href) return null
    return {
      id: row.id,
      label: { bn: row.labelBn, en: row.labelEn },
      badge: row.badgeBn || row.badgeEn ? { bn: row.badgeBn ?? row.badgeEn ?? "", en: row.badgeEn } : null,
      href: info.href,
      linkType: row.linkType,
      showInBottomNav: row.showInBottomNav,
      children: children.filter((child): child is PublicMenuItem => child !== null),
    }
  }).filter((item): item is PublicMenuItem => item !== null)
  return { handle: menu.handle, items, collectionIds: rows.flatMap((row) => (row.collectionId ? [row.collectionId] : [])) }
}

/** The text in the shop language: the English label falls back to the Bangla one. */
export function effectiveText(value: { bn: string; en: string | null }, lang: "bn" | "en"): string {
  return lang === "en" ? (value.en?.trim() || value.bn) : value.bn
}
