import { sql } from "drizzle-orm"
import { type AnySQLiteColumn, check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { createdAt, oneOf, slugRule, updatedAt } from "./shared"

export const categoryStatuses = ["active", "archived"] as const
export type CategoryStatus = (typeof categoryStatuses)[number]

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    parentId: text("parent_id").references((): AnySQLiteColumn => categories.id, { onDelete: "set null" }),
    /** The Bangla name (the admin's original text). */
    name: text("name").notNull(),
    /** English name; the storefront falls back to `name` when it is empty. */
    nameEn: text("name_en"),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    descriptionEn: text("description_en"),
    coverImage: text("cover_image"),
    sortOrder: integer("sort_order").notNull().default(0),
    status: text("status", { enum: categoryStatuses }).notNull().default("active"),
    /** Whether a top level node appears in the mega menu rail. */
    showInMenu: integer("show_in_menu", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_categories_status_sort").on(table.status, table.sortOrder),
    index("idx_categories_parent").on(table.parentId),
    index("idx_categories_parent_sort").on(table.parentId, table.sortOrder),
    slugRule(table.slug, "categories_slug_check"),
    check("categories_status_check", oneOf(table.status, categoryStatuses)),
    check("categories_name_en_check", sql`${table.nameEn} IS NULL OR length(trim(${table.nameEn})) BETWEEN 1 AND 80`),
    check("categories_show_in_menu_check", sql`${table.showInMenu} IN (0, 1)`),
  ],
)

/**
 * Former slugs of a category, kept so an old URL answers 301 to the new one. A slug is either live on one category or
 * in this history for one category, never both for different categories (triggers in the 006 migration).
 */
export const categorySlugHistory = sqliteTable(
  "category_slug_history",
  {
    slug: text("slug").primaryKey(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [index("idx_category_slug_history_category").on(table.categoryId), slugRule(table.slug, "category_slug_history_slug_check")],
)

export type Category = typeof categories.$inferSelect
