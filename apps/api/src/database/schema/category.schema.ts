import { type AnySQLiteColumn, check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { createdAt, oneOf, slugRule, updatedAt } from "./shared"

export const categoryStatuses = ["active", "archived"] as const
export type CategoryStatus = (typeof categoryStatuses)[number]

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    parentId: text("parent_id").references((): AnySQLiteColumn => categories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    coverImage: text("cover_image"),
    sortOrder: integer("sort_order").notNull().default(0),
    status: text("status", { enum: categoryStatuses }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_categories_status_sort").on(table.status, table.sortOrder),
    index("idx_categories_parent").on(table.parentId),
    slugRule(table.slug, "categories_slug_check"),
    check("categories_status_check", oneOf(table.status, categoryStatuses)),
  ],
)

export type Category = typeof categories.$inferSelect
