import { sql } from "drizzle-orm"
import { foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { products } from "./product.schema"

/** Descriptive attributes (brand, origin, organic). They describe a product and feed storefront filters; they never create variants. */
export const attributes = sqliteTable(
  "attributes",
  {
    id: text("id").primaryKey(),
    nameBn: text("name_bn").notNull(),
    nameEn: text("name_en").notNull(),
    isFilter: integer("is_filter", { mode: "boolean" }).notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [uniqueIndex("uq_attributes_name_en").on(sql`lower(${table.nameEn})`)],
)

export const attributeValues = sqliteTable(
  "attribute_values",
  {
    id: text("id").primaryKey(),
    attributeId: text("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "restrict" }),
    labelBn: text("label_bn").notNull(),
    labelEn: text("label_en").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_attribute_values_attribute_id").on(table.attributeId, table.id),
    uniqueIndex("uq_attribute_values_label_en").on(table.attributeId, sql`lower(${table.labelEn})`),
  ],
)

/** One value per attribute per product. */
export const productAttributeValues = sqliteTable(
  "product_attribute_values",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    attributeId: text("attribute_id").notNull(),
    attributeValueId: text("attribute_value_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.attributeId] }),
    index("idx_product_attribute_values_value").on(table.attributeId, table.attributeValueId),
    foreignKey({
      name: "product_attribute_values_value_fk",
      columns: [table.attributeId, table.attributeValueId],
      foreignColumns: [attributeValues.attributeId, attributeValues.id],
    }).onDelete("restrict"),
  ],
)

export type Attribute = typeof attributes.$inferSelect
export type AttributeValue = typeof attributeValues.$inferSelect
