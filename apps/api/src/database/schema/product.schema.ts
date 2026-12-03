import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { categories } from "./category.schema"
import { createdAt, oneOf, slugRule, updatedAt } from "./shared"

export const productStatuses = ["active", "draft", "archived"] as const
export const storefrontStatuses = ["draft", "published", "archived"] as const
export type ProductStatus = (typeof productStatuses)[number]
export type StorefrontProductStatus = (typeof storefrontStatuses)[number]

/**
 * A product groups its variants (see variant.schema.ts): SKU, barcode, price, cost, unit and stock live
 * on the variant, so a product with several sizes keeps one listing, one description and one slug.
 */
export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    description: text("description"),
    isPerishable: integer("is_perishable", { mode: "boolean" }).notNull().default(false),
    isOrganic: integer("is_organic", { mode: "boolean" }).notNull().default(false),
    status: text("status", { enum: productStatuses }).notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_products_category_status").on(table.categoryId, table.status),
    index("idx_products_status").on(table.status),
    check("products_status_check", oneOf(table.status, productStatuses)),
  ],
)

export const productImages = sqliteTable(
  "product_images",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    altText: text("alt_text"),
    sortOrder: integer("sort_order").notNull().default(0),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [
    index("idx_product_images_product").on(table.productId, table.sortOrder),
    uniqueIndex("uq_product_images_primary").on(table.productId).where(sql`${table.isPrimary} = 1`),
    // Target of variants_image_fk: a variant can only point at an image of its own product.
    uniqueIndex("uq_product_images_id_product").on(table.id, table.productId),
  ],
)

export const storefrontProducts = sqliteTable(
  "storefront_products",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .unique()
      .references(() => products.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    displayTitle: text("display_title"),
    shortDescription: text("short_description"),
    status: text("status", { enum: storefrontStatuses }).notNull().default("draft"),
    publishedAt: text("published_at"),
    isFeatured: integer("is_featured", { mode: "boolean" }).notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    seoKeywords: text("seo_keywords"),
    canonicalUrl: text("canonical_url"),
    ogTitle: text("og_title"),
    ogDescription: text("og_description"),
    ogImage: text("og_image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_storefront_products_status_featured").on(table.status, table.isFeatured, table.sortOrder),
    slugRule(table.slug, "storefront_products_slug_check"),
    check("storefront_products_status_check", oneOf(table.status, storefrontStatuses)),
  ],
)

export type Product = typeof products.$inferSelect
export type StorefrontProduct = typeof storefrontProducts.$inferSelect
