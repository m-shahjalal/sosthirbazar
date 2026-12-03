import { sql } from "drizzle-orm"
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { products } from "./product.schema"

/** A product uses at most this many options (Shopify style). Enforced by `product_options.position`. */
export const maxProductOptions = 3

/** Reusable variant options (Weight, Size, Pack). They create variants; attributes never do. */
export const options = sqliteTable(
  "options",
  {
    id: text("id").primaryKey(),
    nameBn: text("name_bn").notNull(),
    nameEn: text("name_en").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [uniqueIndex("uq_options_name_en").on(sql`lower(${table.nameEn})`)],
)

export const optionValues = sqliteTable(
  "option_values",
  {
    id: text("id").primaryKey(),
    optionId: text("option_id")
      .notNull()
      .references(() => options.id, { onDelete: "restrict" }),
    labelBn: text("label_bn").notNull(),
    labelEn: text("label_en").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    // Target of the composite foreign keys that tie a value to its option.
    uniqueIndex("uq_option_values_option_id").on(table.optionId, table.id),
    uniqueIndex("uq_option_values_label_en").on(table.optionId, sql`lower(${table.labelEn})`),
  ],
)

/** Which options a product uses, in display order (position 0 to 2). */
export const productOptions = sqliteTable(
  "product_options",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    optionId: text("option_id")
      .notNull()
      .references(() => options.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.optionId] }),
    uniqueIndex("uq_product_options_position").on(table.productId, table.position),
    index("idx_product_options_option").on(table.optionId),
    check("product_options_position_check", sql`${table.position} BETWEEN 0 AND ${sql.raw(String(maxProductOptions - 1))}`),
  ],
)

export type Option = typeof options.$inferSelect
export type OptionValue = typeof optionValues.$inferSelect

