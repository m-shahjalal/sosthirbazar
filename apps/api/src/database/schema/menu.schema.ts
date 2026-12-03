import { sql } from "drizzle-orm"
import { type AnySQLiteColumn, check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { categories } from "./category.schema"
import { collections } from "./collection.schema"
import { products } from "./product.schema"
import { createdAt, oneOf, updatedAt } from "./shared"

export const menuHandles = ["main", "footer"] as const
export type MenuHandle = (typeof menuHandles)[number]

export const menuLinkTypes = ["collection", "category", "product", "page", "url"] as const
export type MenuLinkType = (typeof menuLinkTypes)[number]

/** Static storefront pages a menu item can point at. `track` is the guest order tracking page. */
export const menuPageKeys = ["contact", "delivery_policy", "return_policy", "track"] as const
export type MenuPageKey = (typeof menuPageKeys)[number]

/** One row per navigation menu. `updated_at` is the optimistic concurrency token of a save (`baseUpdatedAt`). */
export const menus = sqliteTable(
  "menus",
  {
    id: text("id").primaryKey(),
    handle: text("handle", { enum: menuHandles }).notNull().unique(),
    title: text("title").notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [check("menus_handle_check", oneOf(table.handle, menuHandles)), check("menus_title_check", sql`length(trim(${table.title})) BETWEEN 1 AND 60`)],
)

/**
 * A node of a menu tree (at most 3 levels, enforced by triggers; depth is derived, never stored). Exactly the target
 * column that matches `link_type` is set. Targets use RESTRICT: an item never silently loses its target.
 */
export const menuItems = sqliteTable(
  "menu_items",
  {
    id: text("id").primaryKey(),
    menuId: text("menu_id")
      .notNull()
      .references(() => menus.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnySQLiteColumn => menuItems.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    labelBn: text("label_bn").notNull(),
    labelEn: text("label_en"),
    badgeBn: text("badge_bn"),
    badgeEn: text("badge_en"),
    linkType: text("link_type", { enum: menuLinkTypes }).notNull(),
    collectionId: text("collection_id").references(() => collections.id, { onDelete: "restrict" }),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "restrict" }),
    productId: text("product_id").references(() => products.id, { onDelete: "restrict" }),
    pageKey: text("page_key", { enum: menuPageKeys }),
    url: text("url"),
    isVisible: integer("is_visible", { mode: "boolean" }).notNull().default(true),
    /** The Offers slot of the mobile bottom nav. At most one per menu (partial unique index). */
    showInBottomNav: integer("show_in_bottom_nav", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_menu_items_menu_parent_sort").on(table.menuId, table.parentId, table.sortOrder),
    uniqueIndex("uq_menu_items_bottom_nav")
      .on(table.menuId)
      .where(sql`${table.showInBottomNav} = 1`),
    check("menu_items_label_bn_check", sql`length(trim(${table.labelBn})) BETWEEN 1 AND 40`),
    check("menu_items_label_en_check", sql`${table.labelEn} IS NULL OR length(trim(${table.labelEn})) BETWEEN 1 AND 40`),
    check("menu_items_badge_bn_check", sql`${table.badgeBn} IS NULL OR length(trim(${table.badgeBn})) BETWEEN 1 AND 12`),
    check("menu_items_badge_en_check", sql`${table.badgeEn} IS NULL OR length(trim(${table.badgeEn})) BETWEEN 1 AND 12`),
    check("menu_items_link_type_check", oneOf(table.linkType, menuLinkTypes)),
    check("menu_items_page_key_check", sql`${table.pageKey} IS NULL OR ${table.pageKey} IN ('contact', 'delivery_policy', 'return_policy', 'track')`),
    check("menu_items_url_check", sql`${table.url} IS NULL OR (length(${table.url}) <= 300 AND ((${table.url} GLOB '/*' AND ${table.url} NOT GLOB '//*') OR ${table.url} GLOB 'https://*'))`),
    check(
      "menu_items_link_check",
      sql`(${table.linkType} = 'collection' AND ${table.collectionId} IS NOT NULL AND ${table.categoryId} IS NULL AND ${table.productId} IS NULL AND ${table.pageKey} IS NULL AND ${table.url} IS NULL)
        OR (${table.linkType} = 'category' AND ${table.categoryId} IS NOT NULL AND ${table.collectionId} IS NULL AND ${table.productId} IS NULL AND ${table.pageKey} IS NULL AND ${table.url} IS NULL)
        OR (${table.linkType} = 'product' AND ${table.productId} IS NOT NULL AND ${table.collectionId} IS NULL AND ${table.categoryId} IS NULL AND ${table.pageKey} IS NULL AND ${table.url} IS NULL)
        OR (${table.linkType} = 'page' AND ${table.pageKey} IS NOT NULL AND ${table.collectionId} IS NULL AND ${table.categoryId} IS NULL AND ${table.productId} IS NULL AND ${table.url} IS NULL)
        OR (${table.linkType} = 'url' AND ${table.url} IS NOT NULL AND ${table.collectionId} IS NULL AND ${table.categoryId} IS NULL AND ${table.productId} IS NULL AND ${table.pageKey} IS NULL)`,
    ),
    check("menu_items_visible_check", sql`${table.isVisible} IN (0, 1)`),
    check("menu_items_bottom_nav_check", sql`${table.showInBottomNav} IN (0, 1)`),
  ],
)

export type Menu = typeof menus.$inferSelect
export type MenuItem = typeof menuItems.$inferSelect
