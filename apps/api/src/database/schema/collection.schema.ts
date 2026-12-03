import { sql } from "drizzle-orm"
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { attributeValues } from "./attribute.schema"
import { categories } from "./category.schema"
import { products } from "./product.schema"
import { createdAt, oneOf, slugRule, updatedAt } from "./shared"

export const collectionKinds = ["manual", "automated"] as const
export type CollectionKind = (typeof collectionKinds)[number]

export const collectionMatchModes = ["all", "any"] as const
export const collectionSorts = ["manual", "best_selling", "price_asc", "price_desc", "newest", "shuffle"] as const
export type CollectionSort = (typeof collectionSorts)[number]
export const collectionStatuses = ["draft", "active"] as const
export const collectionRuleFields = ["category", "attribute_value", "price_gte", "price_lte", "in_stock", "on_discount", "organic", "new_within_days"] as const
export type CollectionRuleField = (typeof collectionRuleFields)[number]

const DATE_SHAPE = "[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]"

/**
 * A named set of products: picked by hand (`collection_products`) or computed from rules (`collection_rules`).
 * Visible means status active and today (Dhaka) inside the inclusive window. Membership and counts are derived.
 */
export const collections = sqliteTable(
  "collections",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    titleBn: text("title_bn").notNull(),
    titleEn: text("title_en"),
    descriptionBn: text("description_bn"),
    descriptionEn: text("description_en"),
    /** 3:1 banner (media URL). */
    imageUrl: text("image_url"),
    imageAltBn: text("image_alt_bn"),
    imageAltEn: text("image_alt_en"),
    /** Immutable after create (trigger collections_kind_immutable). */
    kind: text("kind", { enum: collectionKinds }).notNull(),
    matchMode: text("match_mode", { enum: collectionMatchModes }).notNull().default("all"),
    defaultSort: text("default_sort", { enum: collectionSorts }).notNull(),
    /** Dhaka calendar dates, inclusive. */
    startsOn: text("starts_on"),
    endsOn: text("ends_on"),
    status: text("status", { enum: collectionStatuses }).notNull().default("draft"),
    /** Order of the collection rows on the home page and in the admin list. */
    sortOrder: integer("sort_order").notNull().default(0),
    showOnHome: integer("show_on_home", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    slugRule(table.slug, "collections_slug_check"),
    check("collections_title_bn_check", sql`length(trim(${table.titleBn})) BETWEEN 1 AND 80`),
    check("collections_title_en_check", sql`${table.titleEn} IS NULL OR length(trim(${table.titleEn})) BETWEEN 1 AND 80`),
    check("collections_description_bn_check", sql`${table.descriptionBn} IS NULL OR length(${table.descriptionBn}) <= 600`),
    check("collections_description_en_check", sql`${table.descriptionEn} IS NULL OR length(${table.descriptionEn}) <= 600`),
    check("collections_kind_check", oneOf(table.kind, collectionKinds)),
    check("collections_match_mode_check", oneOf(table.matchMode, collectionMatchModes)),
    check("collections_default_sort_check", oneOf(table.defaultSort, collectionSorts)),
    check("collections_manual_sort_check", sql`${table.kind} = 'manual' OR ${table.defaultSort} <> 'manual'`),
    check("collections_status_check", oneOf(table.status, collectionStatuses)),
    check("collections_starts_on_check", sql`${table.startsOn} IS NULL OR ${table.startsOn} GLOB ${sql.raw(`'${DATE_SHAPE}'`)}`),
    check("collections_ends_on_check", sql`${table.endsOn} IS NULL OR ${table.endsOn} GLOB ${sql.raw(`'${DATE_SHAPE}'`)}`),
    check("collections_window_check", sql`${table.startsOn} IS NULL OR ${table.endsOn} IS NULL OR ${table.endsOn} >= ${table.startsOn}`),
  ],
)

export const collectionProducts = sqliteTable(
  "collection_products",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.productId] }),
    // Not unique, so a reorder is one batch of updates with no temporary offsets; ties break by product_id.
    index("idx_collection_products_position").on(table.collectionId, table.position),
    index("idx_collection_products_product").on(table.productId),
    check("collection_products_position_check", sql`${table.position} >= 0`),
  ],
)

export const collectionRules = sqliteTable(
  "collection_rules",
  {
    id: text("id").primaryKey(),
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    field: text("field", { enum: collectionRuleFields }).notNull(),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "restrict" }),
    attributeValueId: text("attribute_value_id").references(() => attributeValues.id, { onDelete: "restrict" }),
    /** Paisa for price_gte and price_lte, days for new_within_days. */
    intValue: integer("int_value"),
  },
  (table) => [
    index("idx_collection_rules_collection").on(table.collectionId),
    check("collection_rules_field_check", oneOf(table.field, collectionRuleFields)),
    check("collection_rules_int_check", sql`${table.intValue} IS NULL OR (${table.field} IN ('price_gte', 'price_lte') AND ${table.intValue} >= 0) OR (${table.field} = 'new_within_days' AND ${table.intValue} BETWEEN 1 AND 365)`),
    check(
      "collection_rules_shape",
      sql`(${table.field} = 'category' AND ${table.categoryId} IS NOT NULL AND ${table.attributeValueId} IS NULL AND ${table.intValue} IS NULL)
        OR (${table.field} = 'attribute_value' AND ${table.attributeValueId} IS NOT NULL AND ${table.categoryId} IS NULL AND ${table.intValue} IS NULL)
        OR (${table.field} IN ('price_gte', 'price_lte', 'new_within_days') AND ${table.intValue} IS NOT NULL AND ${table.categoryId} IS NULL AND ${table.attributeValueId} IS NULL)
        OR (${table.field} IN ('in_stock', 'on_discount', 'organic') AND ${table.intValue} IS NULL AND ${table.categoryId} IS NULL AND ${table.attributeValueId} IS NULL)`,
    ),
  ],
)

export type Collection = typeof collections.$inferSelect
