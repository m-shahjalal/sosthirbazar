import type { BatchItem } from "drizzle-orm/batch"
import type { D1Database } from "@cloudflare/workers-types"
import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import type { Db } from "../../../database/client"
import { rawBatchItem } from "../../../database/raw-batch"
import { categories, collections, type MenuHandle, menuItems, type MenuLinkType, type MenuPageKey, menus, products } from "../../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../../lib/app-errors"
import { nowIso } from "../../../lib/time"
import { type ItemRow, readItems, resolveTargets } from "./targets"
import { blank, type FlatMenuItem, MENU_LIMITS, type MenuWarning, saveMenuSchema, validateMenuTree } from "./validation"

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

export async function menuByHandle(db: Db, handle: MenuHandle) {
  const menu = await db.select({ id: menus.id, handle: menus.handle, title: menus.title, updatedAt: menus.updatedAt }).from(menus).where(eq(menus.handle, handle)).get()
  if (!menu) throw new NotFoundError("Menu not found")
  return menu
}

export function nest<T extends { id: string; parentId: string | null }, R>(rows: readonly T[], make: (row: T, children: R[]) => R): R[] {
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
