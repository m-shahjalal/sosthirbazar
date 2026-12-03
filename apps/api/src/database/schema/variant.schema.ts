import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { optionValues } from "./option.schema"
import { productImages, products } from "./product.schema"
import { units } from "./unit.schema"
import { createdAt, oneOf, updatedAt } from "./shared"

export const variantStatuses = ["active", "archived"] as const
export type VariantStatus = (typeof variantStatuses)[number]

/** Threshold given to a new variant (the limit that was hard coded before it became per variant). */
export const defaultLowStockThreshold = 10

/** At most this many variants per product. Enforced by the API and audited. */
export const maxVariantsPerProduct = 100

/**
 * A sellable variant of a product: SKU, price, cost, unit, pack content and stock. Every product has at
 * least one (`variants_keep_one`); a product without options has exactly one default variant (position 0).
 * The variant title is derived from its option values, never stored (see lib/variants.ts).
 */
export const variants = sqliteTable(
  "variants",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    barcode: text("barcode").unique(),
    price: integer("price").notNull(),
    compareAtPrice: integer("compare_at_price"),
    costPrice: integer("cost_price"),
    unitId: text("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    /** Pack content in `unit` (500 with unit g). Never an order quantity; orders are whole numbers. */
    unitQuantity: real("unit_quantity").notNull().default(1),
    /** Deliberate redundancy: equals sum(stock_movements.delta) of this variant (see database/README.md). */
    stockQuantity: integer("stock_quantity").notNull().default(0),
    /** On hand at or below this (and above 0) is "low stock". The level itself is derived, never stored. */
    lowStockThreshold: integer("low_stock_threshold").notNull().default(defaultLowStockThreshold),
    continueSelling: integer("continue_selling", { mode: "boolean" }).notNull().default(false),
    approximateWeight: integer("approximate_weight", { mode: "boolean" }).notNull().default(false),
    /** One of the product's own images, shown when the variant is selected (null: the primary image). */
    imageId: text("image_id"),
    status: text("status", { enum: variantStatuses }).notNull().default("active"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_variants_product").on(table.productId, table.position),
    index("idx_variants_unit").on(table.unitId),
    index("idx_variants_image").on(table.imageId),
    // The image must belong to the variant's own product. NO ACTION (not RESTRICT) so that deleting a
    // product, which cascades to its images and its variants, is not blocked by the order the cascade runs in.
    foreignKey({
      name: "variants_image_fk",
      columns: [table.imageId, table.productId],
      foreignColumns: [productImages.id, productImages.productId],
    }).onDelete("no action"),
    check("variants_price_check", sql`${table.price} >= 0`),
    check("variants_compare_at_price_check", sql`${table.compareAtPrice} IS NULL OR ${table.compareAtPrice} >= ${table.price}`),
    check("variants_cost_price_check", sql`${table.costPrice} IS NULL OR ${table.costPrice} >= 0`),
    check("variants_unit_quantity_check", sql`${table.unitQuantity} > 0`),
    check("variants_stock_quantity_check", sql`${table.stockQuantity} >= 0 OR ${table.continueSelling} = 1`),
    check("variants_low_stock_threshold_check", sql`${table.lowStockThreshold} >= 0`),
    check("variants_status_check", oneOf(table.status, variantStatuses)),
    check("variants_sku_check", sql`length(trim(${table.sku})) > 0`),
  ],
)

/** The option values that define a variant, one per option the product uses. */
export const variantOptionValues = sqliteTable(
  "variant_option_values",
  {
    variantId: text("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    optionId: text("option_id").notNull(),
    optionValueId: text("option_value_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.variantId, table.optionId] }),
    index("idx_variant_option_values_value").on(table.optionId, table.optionValueId),
    foreignKey({
      name: "variant_option_values_value_fk",
      columns: [table.optionId, table.optionValueId],
      foreignColumns: [optionValues.optionId, optionValues.id],
    }).onDelete("restrict"),
  ],
)

export type Variant = typeof variants.$inferSelect
