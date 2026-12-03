import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { and, asc, count, desc, eq, gte, inArray, ne, notInArray, type SQL, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"
import type { SQLiteColumn } from "drizzle-orm/sqlite-core"

import type { D1Database } from "@cloudflare/workers-types"

import { createDb, type Db } from "../../database/client"
import { rawBatchItem } from "../../database/raw-batch"
import {
  attributeValues,
  categories,
  defaultLowStockThreshold,
  optionValues,
  options,
  orderItems,
  orders,
  productAttributeValues,
  productImages,
  productOptions,
  products,
  stockMovements,
  storefrontProducts,
  units,
  user,
  variantOptionValues,
  variants,
  variantStatuses,
} from "../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-errors"
import { anyOf, csv, facetCountsSchema, facetParam, listParams, offsetOf, orderFrom, search, searchProducts, toCounts, whereExcept } from "../../lib/list"
import { fromPaisa, fromPaisaOrNull, takaAmount, takaPositive, toPaisa, toPaisaOrNull } from "../../lib/money"
import { categoryTrail, fillDays, marginPercent, summaryDays, windowStartIso } from "../../lib/product-summary"
import { slugSchema } from "../../lib/slug"
import { nowIso } from "../../lib/time"
import type { AppEnv } from "../../lib/types"
import { type VariantSetError, checkVariantSet, loadVariantTitles, maxVariantsPerProduct, productLevelSql, variantLevelSql } from "../../lib/variants"

/**
 * Admin products with their variants. A product is saved as a whole (options, variants, attributes, images)
 * in one D1 batch; stock is never written here except as the opening balance of a new variant, which goes
 * through the ledger. Later stock changes use POST /admin/inventory/adjustments (inventory.ts).
 */

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: errorSchema } } })

const optionValueRef = z.object({ optionId: z.string(), valueId: z.string() })

const variantSchema = z.object({
  id: z.string(),
  sku: z.string(),
  barcode: z.string().nullable(),
  price: z.number(),
  compareAtPrice: z.number().nullable(),
  costPrice: z.number().nullable(),
  unitId: z.string(),
  unitQuantity: z.number(),
  stockQuantity: z.number(),
  lowStockThreshold: z.number(),
  continueSelling: z.boolean(),
  approximateWeight: z.boolean(),
  imageId: z.string().nullable(),
  status: z.enum(variantStatuses),
  position: z.number(),
  titleBn: z.string(),
  titleEn: z.string(),
  optionValues: z.array(optionValueRef),
  /** Lines of orders that used this variant: such a variant is archived, never deleted. */
  orderCount: z.number(),
})

const imageSchema = z.object({
  id: z.string(),
  url: z.string(),
  altText: z.string().nullable(),
  sortOrder: z.number(),
  isPrimary: z.boolean(),
})

const storefrontSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    status: z.string(),
    isFeatured: z.boolean(),
    seoTitle: z.string().nullable(),
    seoDescription: z.string().nullable(),
    ogTitle: z.string().nullable(),
    ogDescription: z.string().nullable(),
    ogImage: z.string().nullable(),
  })
  .nullable()

const productRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  categoryId: z.string(),
  categoryName: z.string(),
  status: z.string(),
  imageUrl: z.string().nullable(),
  sku: z.string().nullable(),
  variantCount: z.number(),
  priceMin: z.number(),
  priceMax: z.number(),
  stockTotal: z.number(),
  stockLevel: z.enum(["in", "low", "out"]),
  storefront: storefrontSchema,
})

const productDetailSchema = productRowSchema.extend({
  options: z.array(z.object({ optionId: z.string(), nameBn: z.string(), nameEn: z.string(), valueIds: z.array(z.string()) })),
  variants: z.array(variantSchema),
  attributes: z.array(z.object({ attributeId: z.string(), valueId: z.string() })),
  images: z.array(imageSchema),
})

const variantBody = z.object({
  id: z.string().optional(),
  sku: z.string().trim().max(64).optional(),
  barcode: z.string().trim().max(64).nullable().optional(),
  price: takaPositive,
  compareAtPrice: takaPositive.nullable().optional(),
  costPrice: takaAmount.nullable().optional(),
  unitId: z.string().min(1),
  unitQuantity: z.number().positive().max(1_000_000),
  /** Opening stock of a new variant; ignored for existing variants (stock changes have their own endpoint). */
  stockQuantity: z.number().int().min(0).max(10_000_000).optional(),
  /** Low stock at or below this many units; omitted on an existing variant keeps the stored value, new variants get 10. */
  lowStockThreshold: z.number().int().min(0).max(1_000_000).optional(),
  continueSelling: z.boolean().default(false),
  approximateWeight: z.boolean().default(false),
  imageId: z.string().nullable().optional(),
  status: z.enum(variantStatuses).default("active"),
  optionValues: z.array(optionValueRef).max(10).default([]),
})

const storefrontBody = z.object({
  slug: slugSchema.optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
  isFeatured: z.boolean().optional(),
  seoTitle: z.string().nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  ogTitle: z.string().nullable().optional(),
  ogDescription: z.string().nullable().optional(),
  ogImage: z.string().nullable().optional(),
})

const productBody = z.object({
  name: z.string().trim().min(1).max(200),
  categoryId: z.string().optional(),
  description: z.string().nullable().optional(),
  status: z.enum(["active", "draft", "archived"]).optional(),
  options: z.array(z.object({ optionId: z.string(), valueIds: z.array(z.string()).min(1).max(200) })).max(10).default([]),
  variants: z.array(variantBody).min(1).max(200),
  attributes: z.array(z.object({ attributeId: z.string(), valueId: z.string() })).max(50).default([]),
  /** When omitted the images are left alone. New images carry a client generated id so variants can point at them. */
  images: z
    .array(z.object({ id: z.string().min(1).max(64), url: z.string().min(1).max(500), altText: z.string().max(200).nullable().optional(), isPrimary: z.boolean().default(false) }))
    .max(30)
    .optional(),
  storefront: storefrontBody.optional(),
})
type ProductBody = z.infer<typeof productBody>

const productListQuery = z.object({
  ...listParams,
  status: facetParam("Product statuses, comma separated"),
  category: facetParam("Category ids, comma separated"),
  level: facetParam("Stock levels: in, low, out"),
  storefront: facetParam("Storefront states: published, draft, archived, none"),
})

// Table-qualified by hand: inside a sql template Drizzle drops the table name from column references in a
// single-table select, which would turn `variants.product_id = products.id` into a comparison within one table.
const live = sql.raw("variants.product_id = products.id and variants.status = 'active'")
const anyVariant = sql.raw("variants.product_id = products.id")
const stockTotalSql = sql<number>`coalesce((select sum(variants.stock_quantity) from variants where ${live}), (select sum(variants.stock_quantity) from variants where ${anyVariant}), 0)`
const priceMinSql = sql<number>`coalesce((select min(variants.price) from variants where ${live}), (select min(variants.price) from variants where ${anyVariant}), 0)`
const priceMaxSql = sql<number>`coalesce((select max(variants.price) from variants where ${live}), (select max(variants.price) from variants where ${anyVariant}), 0)`
const variantCountSql = sql<number>`(select count(*) from variants where ${anyVariant})`
const defaultSkuSql = sql<string | null>`(select variants.sku from variants where ${anyVariant} order by variants.position, variants.created_at limit 1)`
const stockLevelColumn = productLevelSql
const storefrontState = sql<string>`coalesce(${storefrontProducts.status}, 'none')`

const listProductsRoute = createRoute({
  method: "get",
  path: "/products",
  tags: ["Admin"],
  request: { query: productListQuery },
  responses: {
    200: {
      description: "One page of products with price range, total stock and storefront state",
      content: {
        "application/json": {
          schema: z.object({
            products: z.array(productRowSchema),
            total: z.number(),
            all: z.number(),
            facets: facetCountsSchema,
            summary: z.object({ units: z.number(), value: z.number(), low: z.number(), out: z.number() }),
          }),
        },
      },
    },
  },
})

const getProductRoute = createRoute({
  method: "get",
  path: "/products/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: "Product with options, variants, attributes and images", content: { "application/json": { schema: z.object({ product: productDetailSchema }) } } },
    404: errorResponse("Product not found"),
  },
})

const createProductRoute = createRoute({
  method: "post",
  path: "/products",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: productBody } } } },
  responses: {
    201: { description: "Product created", content: { "application/json": { schema: z.object({ id: z.string(), ok: z.boolean() }) } } },
    400: errorResponse("Invalid product or variants"),
    409: errorResponse("A SKU or barcode is taken"),
  },
})

const replaceProductRoute = createRoute({
  method: "put",
  path: "/products/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }), body: { content: { "application/json": { schema: productBody } } } },
  responses: {
    200: { description: "Product saved", content: { "application/json": { schema: z.object({ id: z.string(), ok: z.boolean() }) } } },
    400: errorResponse("Invalid product or variants"),
    404: errorResponse("Product not found"),
    409: errorResponse("A SKU or barcode is taken"),
  },
})

const patchProductRoute = createRoute({
  method: "patch",
  path: "/products/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            name: z.string().trim().min(1).max(200).optional(),
            categoryId: z.string().optional(),
            description: z.string().nullable().optional(),
            status: z.enum(["active", "draft", "archived"]).optional(),
            storefront: storefrontBody.optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "Product updated", content: { "application/json": { schema: z.object({ id: z.string(), ok: z.boolean() }) } } },
    400: errorResponse("Validation error"),
    404: errorResponse("Product not found"),
  },
})

const deleteProductRoute = createRoute({
  method: "delete",
  path: "/products/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: "Product deleted", content: { "application/json": { schema: z.object({ success: z.boolean(), id: z.string() }) } } },
    404: errorResponse("Product not found"),
    409: errorResponse("Orders use the product"),
  },
})

const variantListRoute = createRoute({
  method: "get",
  path: "/variants",
  tags: ["Admin"],
  request: { query: z.object({ ...listParams, barcode: z.string().trim().max(64).optional() }) },
  responses: {
    200: {
      description: "Variants across products, searched by SKU, barcode or product name",
      content: {
        "application/json": {
          schema: z.object({
            rows: z.array(
              z.object({
                id: z.string(),
                productId: z.string(),
                productName: z.string(),
                sku: z.string(),
                barcode: z.string().nullable(),
                titleBn: z.string(),
                titleEn: z.string(),
                stockQuantity: z.number(),
                continueSelling: z.boolean(),
                status: z.string(),
              }),
            ),
            total: z.number(),
            all: z.number(),
            facets: facetCountsSchema,
          }),
        },
      },
    },
  },
})

const stockMovementsRoute = createRoute({
  method: "get",
  path: "/products/{id}/stock-movements",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    query: z.object({
      variantId: z.string().optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(20),
    }),
  },
  responses: {
    200: {
      description: "The stock ledger of the product's variants, newest first",
      content: {
        "application/json": {
          schema: z.object({
            movements: z.array(
              z.object({
                id: z.string(),
                variantId: z.string(),
                sku: z.string(),
                titleBn: z.string(),
                titleEn: z.string(),
                delta: z.number(),
                reason: z.string(),
                note: z.string().nullable(),
                orderId: z.string().nullable(),
                orderNumber: z.string().nullable(),
                actorName: z.string().nullable(),
                createdAt: z.string(),
              }),
            ),
            total: z.number(),
            page: z.number(),
            pageSize: z.number(),
          }),
        },
      },
    },
    404: errorResponse("Product not found"),
  },
})

const productSummaryRoute = createRoute({
  method: "get",
  path: "/products/{id}/summary",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: {
      description: "Sales of the last 30 days, stock value, category trail and recent orders of a product, computed from orders and variants",
      content: {
        "application/json": {
          schema: z.object({
            days: z.number(),
            sold: z.object({ units: z.number(), revenue: z.number(), orders: z.number(), cost: z.number().nullable(), marginPercent: z.number().nullable() }),
            daily: z.array(z.object({ date: z.string(), units: z.number(), revenue: z.number() })),
            stock: z.object({ onHand: z.number(), retailValue: z.number(), costValue: z.number().nullable() }),
            categoryTrail: z.array(z.object({ id: z.string(), name: z.string() })),
            recentOrders: z.array(
              z.object({ id: z.string(), orderNumber: z.string(), orderStatus: z.string(), customerName: z.string(), quantity: z.number(), amount: z.number(), placedAt: z.string() }),
            ),
          }),
        },
      },
    },
    404: errorResponse("Product not found"),
  },
})

const stockReconciliationRoute = createRoute({
  method: "get",
  path: "/stock/reconciliation",
  tags: ["Admin"],
  responses: {
    200: {
      description: "Variants whose stock_quantity differs from the sum of their ledger movements (empty when consistent)",
      content: {
        "application/json": {
          schema: z.object({
            mismatches: z.array(
              z.object({
                variantId: z.string(),
                productId: z.string(),
                sku: z.string(),
                name: z.string(),
                stockQuantity: z.number(),
                ledgerSum: z.number(),
                difference: z.number(),
              }),
            ),
          }),
        },
      },
    },
  },
})

// ─── Reading ───────────────────────────────────────────────────────────────

type ProductRow = z.infer<typeof productRowSchema>

async function loadProductRows(db: Db, options: { where?: SQL | undefined; orderBy?: SQL[]; limit?: number; offset?: number }): Promise<ProductRow[]> {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      description: products.description,
      categoryId: products.categoryId,
      categoryName: categories.name,
      status: products.status,
      sku: defaultSkuSql,
      variantCount: variantCountSql.mapWith(Number),
      priceMin: priceMinSql.mapWith(Number),
      priceMax: priceMaxSql.mapWith(Number),
      stockTotal: stockTotalSql.mapWith(Number),
      storefront: {
        id: storefrontProducts.id,
        slug: storefrontProducts.slug,
        status: storefrontProducts.status,
        isFeatured: storefrontProducts.isFeatured,
        seoTitle: storefrontProducts.seoTitle,
        seoDescription: storefrontProducts.seoDescription,
        ogTitle: storefrontProducts.ogTitle,
        ogDescription: storefrontProducts.ogDescription,
        ogImage: storefrontProducts.ogImage,
      },
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(storefrontProducts, eq(storefrontProducts.productId, products.id))
    .where(options.where)
    .orderBy(...(options.orderBy ?? [desc(products.createdAt)]))
    .limit(options.limit ?? -1)
    .offset(options.offset ?? 0)

  const images = rows.length
    ? await db
        .select({ productId: productImages.productId, url: productImages.url, isPrimary: productImages.isPrimary })
        .from(productImages)
        .where(inArray(productImages.productId, rows.map((row) => row.id)))
        .orderBy(asc(productImages.sortOrder))
    : []
  // The primary image wins; otherwise the first by sort order.
  const imageFor = new Map<string, { url: string; primary: boolean }>()
  for (const image of images) {
    const current = imageFor.get(image.productId)
    if (!current || (image.isPrimary && !current.primary)) imageFor.set(image.productId, { url: image.url, primary: image.isPrimary })
  }

  return rows.map(({ storefront, ...row }) => ({
    ...row,
    priceMin: fromPaisa(row.priceMin),
    priceMax: fromPaisa(row.priceMax),
    stockLevel: levelOf(row.stockTotal),
    imageUrl: imageFor.get(row.id)?.url ?? null,
    // A left join yields null columns, not a null object, when there is no storefront row.
    storefront: storefront?.id
      ? { ...storefront, slug: storefront.slug ?? "", status: storefront.status ?? "draft", isFeatured: Boolean(storefront.isFeatured) }
      : null,
  })) as ProductRow[]
}

const levelOf = (total: number): "in" | "low" | "out" => (total <= 0 ? "out" : total <= 10 ? "low" : "in")

async function loadProductDetail(db: Db, id: string) {
  const [row] = await loadProductRows(db, { where: eq(products.id, id) })
  if (!row) return null
  const [variantRows, optionRows, valueRows, attributeRows, imageRows] = await Promise.all([
    db
      .select({
        id: variants.id,
        sku: variants.sku,
        barcode: variants.barcode,
        price: variants.price,
        compareAtPrice: variants.compareAtPrice,
        costPrice: variants.costPrice,
        unitId: variants.unitId,
        unitQuantity: variants.unitQuantity,
        stockQuantity: variants.stockQuantity,
        lowStockThreshold: variants.lowStockThreshold,
        continueSelling: variants.continueSelling,
        approximateWeight: variants.approximateWeight,
        imageId: variants.imageId,
        status: variants.status,
        position: variants.position,
        orderCount: sql<number>`(select count(*) from order_items where order_items.variant_id = variants.id)`.mapWith(Number),
      })
      .from(variants)
      .where(eq(variants.productId, id))
      .orderBy(asc(variants.position), asc(variants.createdAt)),
    db
      .select({ optionId: productOptions.optionId, nameBn: options.nameBn, nameEn: options.nameEn })
      .from(productOptions)
      .innerJoin(options, eq(options.id, productOptions.optionId))
      .where(eq(productOptions.productId, id))
      .orderBy(asc(productOptions.position)),
    db
      .select({ variantId: variantOptionValues.variantId, optionId: variantOptionValues.optionId, valueId: variantOptionValues.optionValueId })
      .from(variantOptionValues)
      .innerJoin(variants, eq(variants.id, variantOptionValues.variantId))
      .where(eq(variants.productId, id)),
    db
      .select({ attributeId: productAttributeValues.attributeId, valueId: productAttributeValues.attributeValueId })
      .from(productAttributeValues)
      .where(eq(productAttributeValues.productId, id)),
    db
      .select({ id: productImages.id, url: productImages.url, altText: productImages.altText, sortOrder: productImages.sortOrder, isPrimary: productImages.isPrimary })
      .from(productImages)
      .where(eq(productImages.productId, id))
      .orderBy(asc(productImages.sortOrder)),
  ])
  const titles = await loadVariantTitles(db, variantRows.map((variant) => variant.id))
  // The values a product offers per option are the ones its variants use, in option value order.
  const order = new Map<string, number>()
  if (valueRows.length) {
    const ordered = await db
      .select({ id: optionValues.id, sortOrder: optionValues.sortOrder })
      .from(optionValues)
      .where(inArray(optionValues.optionId, optionRows.map((option) => option.optionId)))
    for (const value of ordered) order.set(value.id, value.sortOrder)
  }
  return {
    ...row,
    options: optionRows.map((option) => ({
      ...option,
      valueIds: [...new Set(valueRows.filter((value) => value.optionId === option.optionId).map((value) => value.valueId))].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)),
    })),
    variants: variantRows.map((variant) => ({
      ...variant,
      price: fromPaisa(variant.price),
      compareAtPrice: fromPaisaOrNull(variant.compareAtPrice),
      costPrice: fromPaisaOrNull(variant.costPrice),
      titleBn: titles.get(variant.id)?.bn ?? "",
      titleEn: titles.get(variant.id)?.en ?? "",
      optionValues: valueRows.filter((value) => value.variantId === variant.id).map(({ optionId, valueId }) => ({ optionId, valueId })),
    })),
    attributes: attributeRows,
    images: imageRows,
  }
}

/** Storefront slug that keeps Bangla letters, with a short suffix when taken. */
async function uniqueStorefrontSlug(db: Db, name: string) {
  const base =
    name
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "product"
  const taken = await db.select({ id: storefrontProducts.id }).from(storefrontProducts).where(eq(storefrontProducts.slug, base)).get()
  return taken ? `${base}-${crypto.randomUUID().slice(0, 4)}` : base
}

// ─── Writing ───────────────────────────────────────────────────────────────

const variantMessages: Record<VariantSetError, string> = {
  too_many_options: "A product can have at most 3 options",
  duplicate_option: "An option is used twice",
  option_without_values: "Every option needs at least one value",
  too_many_variants: `A product can have at most ${maxVariantsPerProduct} variants`,
  no_variants: "A product needs at least one variant",
  default_variant_only: "A product without options has exactly one variant",
  missing_option_value: "Every variant needs one value for each option",
  value_not_selected: "A variant uses a value that is not selected for the product",
  duplicate_combination: "Two variants have the same combination of option values",
  duplicate_sku: "Two variants have the same SKU",
  duplicate_barcode: "Two variants have the same barcode",
}

/** `column in (ids)` through json_each: no 100 bound parameter limit, one parameter however long the list. */
const inJson = (column: SQLiteColumn, ids: readonly string[]) => sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`

/** Everything one save needs from the database, read before the batch (the batch re-checks through constraints). */
async function validateAgainstDatabase(db: Db, body: ProductBody, merged: ProductBody["variants"]) {
  const unitIds = [...new Set(merged.map((variant) => variant.unitId))]
  const optionIds = body.options.map((option) => option.optionId)
  const valueIds = [...new Set(body.options.flatMap((option) => option.valueIds))]
  const [unitRows, optionRows, valueRows, attributeRows] = await Promise.all([
    db.select({ id: units.id, status: units.status }).from(units).where(inJson(units.id, unitIds)),
    db.select({ id: options.id }).from(options).where(inJson(options.id, optionIds)),
    db.select({ id: optionValues.id, optionId: optionValues.optionId }).from(optionValues).where(inJson(optionValues.id, valueIds)),
    db
      .select({ attributeId: attributeValues.attributeId, id: attributeValues.id })
      .from(attributeValues)
      .where(inJson(attributeValues.id, body.attributes.map((attribute) => attribute.valueId))),
  ])
  for (const [index, variant] of merged.entries()) {
    if (!unitRows.some((unit) => unit.id === variant.unitId)) throw new BadRequestError("Unknown unit", "UNIT_UNKNOWN", { variantIndex: index })
  }
  if (optionRows.length !== new Set(optionIds).size) throw new BadRequestError("Unknown option", "OPTION_UNKNOWN")
  for (const option of body.options) {
    for (const valueId of option.valueIds) {
      if (!valueRows.some((value) => value.id === valueId && value.optionId === option.optionId)) {
        throw new BadRequestError("Unknown option value", "OPTION_VALUE_UNKNOWN")
      }
    }
  }
  const seenAttributes = new Set<string>()
  for (const attribute of body.attributes) {
    if (seenAttributes.has(attribute.attributeId)) throw new BadRequestError("An attribute has one value per product", "ATTRIBUTE_DUPLICATE")
    seenAttributes.add(attribute.attributeId)
    if (!attributeRows.some((value) => value.id === attribute.valueId && value.attributeId === attribute.attributeId)) {
      throw new BadRequestError("Unknown attribute value", "ATTRIBUTE_VALUE_UNKNOWN")
    }
  }
}

async function assertCodesFree(db: Db, rows: { id?: string | undefined; sku: string; barcode: string | null }[]) {
  const skus = rows.map((row) => row.sku.toLowerCase())
  const barcodes = rows.flatMap((row) => (row.barcode ? [row.barcode.toLowerCase()] : []))
  const own = rows.flatMap((row) => (row.id ? [row.id] : []))
  const taken = await db
    .select({ id: variants.id, sku: variants.sku, barcode: variants.barcode })
    .from(variants)
    .where(
      and(
        sql`(lower(${variants.sku}) in (select value from json_each(${JSON.stringify(skus)})) or lower(coalesce(${variants.barcode}, '')) in (select value from json_each(${JSON.stringify(barcodes)})))`,
        sql`${variants.id} not in (select value from json_each(${JSON.stringify(own)}))`,
      ),
    )
  for (const [index, row] of rows.entries()) {
    const sku = taken.find((other) => other.sku.toLowerCase() === row.sku.toLowerCase())
    if (sku) throw new ConflictError(`SKU "${row.sku}" is already in use`, "SKU_TAKEN", { variantIndex: index, field: "sku" })
    const barcode = row.barcode ? taken.find((other) => other.barcode?.toLowerCase() === row.barcode?.toLowerCase()) : undefined
    if (barcode) throw new ConflictError(`Barcode "${row.barcode}" is already in use`, "BARCODE_TAKEN", { variantIndex: index, field: "barcode" })
  }
}

const generateSku = () => `SKU-${crypto.randomUUID().slice(0, 8).toUpperCase()}`

/** json_each over a bound JSON array: one parameter however many rows. */
const rowsOf = (rows: unknown[]) => sql`json_each(${JSON.stringify(rows)})`
const field = (name: string) => sql.raw(`json_extract(value, '$.${name}')`)

type ExistingVariant = {
  id: string
  sku: string
  stockQuantity: number
  continueSelling: boolean
  orderCount: number
  status: string
  optionValues: { optionId: string; valueId: string }[]
}

async function saveProduct(db: Db, d1: D1Database, id: string | null, body: ProductBody): Promise<string> {
  const run = (query: SQL) => rawBatchItem(d1, query)
  const productId = id ?? crypto.randomUUID()
  const isNew = id === null

  // Category: required by the schema; on create fall back to the first active one when none is sent.
  let categoryId = body.categoryId ?? null
  if (categoryId) {
    if (!(await db.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).get())) throw new BadRequestError("Category not found", "CATEGORY_UNKNOWN")
  } else if (isNew) {
    const first = await db.select({ id: categories.id }).from(categories).where(eq(categories.status, "active")).orderBy(asc(categories.sortOrder)).get()
    if (!first) throw new BadRequestError("Create a category before adding products", "NO_CATEGORY")
    categoryId = first.id
  }

  // The variants the product has now. Variants with orders are never deleted: when the form no longer lists
  // one it is kept as archived with its option values, so old orders keep their variant.
  const existing: ExistingVariant[] = []
  if (!isNew) {
    const rows = await db
      .select({
        id: variants.id,
        sku: variants.sku,
        stockQuantity: variants.stockQuantity,
        continueSelling: variants.continueSelling,
        status: variants.status,
        orderCount: sql<number>`(select count(*) from order_items where order_items.variant_id = variants.id)`.mapWith(Number),
      })
      .from(variants)
      .where(eq(variants.productId, productId))
    const values = await db
      .select({ variantId: variantOptionValues.variantId, optionId: variantOptionValues.optionId, valueId: variantOptionValues.optionValueId })
      .from(variantOptionValues)
      .innerJoin(variants, eq(variants.id, variantOptionValues.variantId))
      .where(eq(variants.productId, productId))
    for (const row of rows) existing.push({ ...row, optionValues: values.filter((value) => value.variantId === row.id) })
  }
  const known = new Map(existing.map((variant) => [variant.id, variant]))
  for (const [index, variant] of body.variants.entries()) {
    if (variant.id && !known.has(variant.id)) throw new BadRequestError("Unknown variant", "VARIANT_UNKNOWN", { variantIndex: index })
  }
  const listed = new Set(body.variants.flatMap((variant) => (variant.id ? [variant.id] : [])))
  const omitted = existing.filter((variant) => !listed.has(variant.id))
  const archivedAuto = omitted.filter((variant) => variant.orderCount > 0)
  const removed = omitted.filter((variant) => variant.orderCount === 0)

  // The structural rules, over the listed variants plus the archived ones kept for their orders.
  const selectedOptions = new Set(body.options.map((option) => option.optionId))
  for (const kept of archivedAuto) {
    if (kept.optionValues.some((value) => !selectedOptions.has(value.optionId)) || kept.optionValues.length !== body.options.length) {
      throw new ConflictError(`A variant with orders uses an option this product no longer has (${kept.sku}). Keep the option or keep that variant's values`, "OPTION_IN_USE")
    }
  }
  const withSku = body.variants.map((variant) => ({ ...variant, sku: variant.sku?.trim() || generateSku(), barcode: variant.barcode?.trim() || null }))
  const problem = checkVariantSet({
    options: body.options,
    variants: [...withSku, ...archivedAuto.map((kept) => ({ sku: kept.sku, optionValues: kept.optionValues }))],
  })
  if (problem) {
    const index = problem.index !== undefined && problem.index < withSku.length ? problem.index : undefined
    throw new BadRequestError(variantMessages[problem.error], problem.error.toUpperCase(), index === undefined ? undefined : { variantIndex: index })
  }
  await validateAgainstDatabase(db, body, withSku)

  for (const [index, variant] of withSku.entries()) {
    if (variant.compareAtPrice != null && toPaisa(variant.compareAtPrice) < toPaisa(variant.price)) {
      throw new BadRequestError("Compare-at price must not be below the price", "COMPARE_AT_BELOW_PRICE", { variantIndex: index })
    }
    const current = variant.id ? known.get(variant.id) : undefined
    if (current && !variant.continueSelling && current.continueSelling && current.stockQuantity < 0) {
      throw new ConflictError("Stock is negative. Receive stock before turning off continue selling", "NEGATIVE_STOCK", { variantIndex: index })
    }
  }
  await assertCodesFree(db, withSku.map((variant) => ({ id: variant.id, sku: variant.sku, barcode: variant.barcode })))

  // Images: new ones come with client ids so variants can point at them in the same save.
  let images = body.images
  if (images) {
    const ids = new Set<string>()
    for (const image of images) {
      if (ids.has(image.id)) throw new BadRequestError("An image is listed twice", "IMAGE_DUPLICATE")
      ids.add(image.id)
    }
    const foreign = await db
      .select({ id: productImages.id })
      .from(productImages)
      .where(and(inJson(productImages.id, images.map((image) => image.id)), ne(productImages.productId, productId)))
      .get()
    if (foreign) throw new BadRequestError("Unknown image", "IMAGE_UNKNOWN")
    if (images.length > 0 && !images.some((image) => image.isPrimary)) images = images.map((image, index) => ({ ...image, isPrimary: index === 0 }))
    if (images.filter((image) => image.isPrimary).length > 1) throw new BadRequestError("Only one image can be primary", "IMAGE_PRIMARY")
  }
  const imageIds = images
    ? new Set(images.map((image) => image.id))
    : new Set((await db.select({ id: productImages.id }).from(productImages).where(eq(productImages.productId, productId))).map((image) => image.id))
  // An image that is going away takes the variant references with it; one that never existed is an error.
  const ownedImages = new Set((await db.select({ id: productImages.id }).from(productImages).where(eq(productImages.productId, productId))).map((image) => image.id))
  for (const [index, variant] of withSku.entries()) {
    if (!variant.imageId || imageIds.has(variant.imageId)) continue
    if (!ownedImages.has(variant.imageId)) throw new BadRequestError("A variant uses an image that is not one of the product's images", "VARIANT_IMAGE_UNKNOWN", { variantIndex: index })
    withSku[index] = { ...variant, imageId: null }
  }

  if (body.storefront?.slug !== undefined) {
    const slugTaken = await db
      .select({ id: storefrontProducts.id })
      .from(storefrontProducts)
      .where(and(eq(storefrontProducts.slug, body.storefront.slug), ne(storefrontProducts.productId, productId)))
      .get()
    if (slugTaken) throw new ConflictError(`Slug "${body.storefront.slug}" is already in use`, "SLUG_TAKEN")
  }

  // ── The batch: one transaction.
  const now = nowIso()
  const name = body.name.trim()
  const statements: BatchItem<"sqlite">[] = []
  if (isNew) {
    statements.push(
      db.insert(products).values({ id: productId, categoryId: categoryId as string, name, description: body.description ?? null, status: body.status ?? "active" }),
      db.insert(storefrontProducts).values({ id: crypto.randomUUID(), productId, slug: await uniqueStorefrontSlug(db, name), status: "draft" }),
    )
  } else {
    statements.push(db.update(products).set({ name, categoryId: categoryId ?? undefined, description: body.description, status: body.status, updatedAt: now }).where(eq(products.id, productId)))
    if (body.storefront) statements.push(storefrontUpdate(db, productId, body.storefront, now))
  }

  if (images) {
    const keep = JSON.stringify(images.map((image) => image.id))
    statements.push(
      // A variant must not point at an image that is about to go.
      run(sql`update variants set image_id = null where product_id = ${productId} and image_id is not null and image_id not in (select value from json_each(${keep}))`),
      run(sql`delete from product_images where product_id = ${productId} and id not in (select value from json_each(${keep}))`),
      run(sql`update product_images set is_primary = 0 where product_id = ${productId}`),
    )
    if (images.length) {
      const imageRows = images.map((image, index) => ({ id: image.id, url: image.url, altText: image.altText ?? null, sortOrder: index, isPrimary: image.isPrimary ? 1 : 0 }))
      statements.push(
        run(sql`insert into product_images (id, product_id, url, alt_text, sort_order, is_primary)
          select ${field("id")}, ${productId}, ${field("url")}, ${field("altText")}, ${field("sortOrder")}, ${field("isPrimary")} from ${rowsOf(imageRows)} where true
          on conflict (id) do update set url = excluded.url, alt_text = excluded.alt_text, sort_order = excluded.sort_order, is_primary = excluded.is_primary`),
      )
    }
  }

  // Options: values first (a trigger refuses removing an option a variant still uses), then the option list.
  statements.push(
    run(sql`delete from variant_option_values where variant_id in (select id from variants where product_id = ${productId})`),
    db.delete(productOptions).where(eq(productOptions.productId, productId)),
  )
  if (body.options.length) {
    statements.push(run(sql`insert into product_options (product_id, option_id, position) select ${productId}, ${field("optionId")}, ${field("position")} from ${rowsOf(body.options.map((option, position) => ({ optionId: option.optionId, position })))} where true`))
  }

  const prepared = withSku.map((variant, index) => ({ ...variant, id: variant.id ?? crypto.randomUUID(), isNew: !variant.id, position: index }))
  const toJson = (variant: (typeof prepared)[number]) => ({
    id: variant.id,
    sku: variant.sku,
    barcode: variant.barcode,
    price: toPaisa(variant.price),
    compareAtPrice: toPaisaOrNull(variant.compareAtPrice),
    costPrice: toPaisaOrNull(variant.costPrice),
    unitId: variant.unitId,
    unitQuantity: variant.unitQuantity,
    stock: variant.stockQuantity ?? 0,
    lowStockThreshold: variant.lowStockThreshold ?? null,
    continueSelling: variant.continueSelling ? 1 : 0,
    approximateWeight: variant.approximateWeight ? 1 : 0,
    imageId: variant.imageId ?? null,
    status: variant.status,
    position: variant.position,
  })
  const freshJson = prepared.filter((variant) => variant.isNew).map(toJson)
  const changedJson = prepared.filter((variant) => !variant.isNew).map(toJson)

  if (changedJson.length) {
    statements.push(
      run(sql`update variants set
          sku = j.sku, barcode = j.barcode, price = j.price, compare_at_price = j.compareAtPrice, cost_price = j.costPrice,
          unit_id = j.unitId, unit_quantity = j.unitQuantity, low_stock_threshold = coalesce(j.lowStockThreshold, variants.low_stock_threshold), continue_selling = j.continueSelling,
          approximate_weight = j.approximateWeight, image_id = j.imageId, status = j.status, position = j.position, updated_at = ${now}
        from (select ${field("id")} as id, ${field("sku")} as sku, ${field("barcode")} as barcode, ${field("price")} as price,
            ${field("compareAtPrice")} as compareAtPrice, ${field("costPrice")} as costPrice, ${field("unitId")} as unitId,
            ${field("unitQuantity")} as unitQuantity, ${field("lowStockThreshold")} as lowStockThreshold, ${field("continueSelling")} as continueSelling,
            ${field("approximateWeight")} as approximateWeight, ${field("imageId")} as imageId, ${field("status")} as status,
            ${field("position")} as position from ${rowsOf(changedJson)}) j
        where variants.id = j.id and variants.product_id = ${productId}`),
    )
  }
  if (freshJson.length) {
    statements.push(
      run(sql`insert into variants (id, product_id, sku, barcode, price, compare_at_price, cost_price, unit_id, unit_quantity, stock_quantity, low_stock_threshold, continue_selling, approximate_weight, image_id, status, position)
        select ${field("id")}, ${productId}, ${field("sku")}, ${field("barcode")}, ${field("price")}, ${field("compareAtPrice")}, ${field("costPrice")}, ${field("unitId")}, ${field("unitQuantity")}, ${field("stock")}, coalesce(${field("lowStockThreshold")}, ${defaultLowStockThreshold}), ${field("continueSelling")}, ${field("approximateWeight")}, ${field("imageId")}, ${field("status")}, ${field("position")}
        from ${rowsOf(freshJson)} where true`),
      // Opening stock goes through the ledger in the same batch.
      run(sql`insert into stock_movements (id, variant_id, delta, reason, order_id, note, created_at)
        select lower(hex(randomblob(16))), ${field("id")}, ${field("stock")}, 'received', null, 'Opening balance', ${now} from ${rowsOf(freshJson)} where ${field("stock")} > 0`),
    )
  }
  // Archived variants kept for their orders keep their option values; the rest are rewritten.
  const valueRows = [
    ...prepared.flatMap((variant) => variant.optionValues.map((value) => ({ variantId: variant.id, optionId: value.optionId, valueId: value.valueId }))),
    ...archivedAuto.flatMap((kept) => kept.optionValues.map((value) => ({ variantId: kept.id, optionId: value.optionId, valueId: value.valueId }))),
  ]
  if (valueRows.length) {
    statements.push(run(sql`insert into variant_option_values (variant_id, option_id, option_value_id) select ${field("variantId")}, ${field("optionId")}, ${field("valueId")} from ${rowsOf(valueRows)} where true`))
  }
  if (archivedAuto.length) {
    statements.push(run(sql`update variants set status = 'archived', updated_at = ${now} where id in (select value from json_each(${JSON.stringify(archivedAuto.map((kept) => kept.id))}))`))
  }
  if (removed.length) {
    statements.push(run(sql`delete from variants where id in (select value from json_each(${JSON.stringify(removed.map((variant) => variant.id))}))`))
  }

  statements.push(db.delete(productAttributeValues).where(eq(productAttributeValues.productId, productId)))
  if (body.attributes.length) {
    statements.push(run(sql`insert into product_attribute_values (product_id, attribute_id, attribute_value_id) select ${productId}, ${field("attributeId")}, ${field("valueId")} from ${rowsOf(body.attributes)} where true`))
  }

  try {
    await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
  } catch (error) {
    // A race on a SKU or barcode: find out from the data which row is the culprit.
    await assertCodesFree(db, withSku.map((variant) => ({ id: variant.id, sku: variant.sku, barcode: variant.barcode })))
    throw error
  }
  return productId
}

function storefrontUpdate(db: Db, productId: string, sf: z.infer<typeof storefrontBody>, now: string) {
  return db
    .update(storefrontProducts)
    .set({
      slug: sf.slug,
      status: sf.status,
      publishedAt: sf.status === "published" ? now : undefined,
      isFeatured: sf.isFeatured,
      seoTitle: sf.seoTitle,
      seoDescription: sf.seoDescription,
      ogTitle: sf.ogTitle,
      ogDescription: sf.ogDescription,
      ogImage: sf.ogImage,
      updatedAt: now,
    })
    .where(eq(storefrontProducts.productId, productId))
}

// ─── Routes ────────────────────────────────────────────────────────────────

type ProductListQuery = z.infer<typeof productListQuery>

async function listProducts(db: Db, query: ProductListQuery) {
  const conditions = {
    q: searchProducts(query.q, products.id),
    status: anyOf(products.status, csv(query.status)),
    category: anyOf(products.categoryId, csv(query.category)),
    level: anyOf(stockLevelColumn, csv(query.level)),
    storefront: anyOf(storefrontState, csv(query.storefront)),
  }
  const counted = (expression: SQL | typeof products.status | typeof products.categoryId, skip?: keyof typeof conditions) =>
    db
      .select({ value: sql<string>`${expression}`, count: count() })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .leftJoin(storefrontProducts, eq(storefrontProducts.productId, products.id))
      .where(whereExcept(conditions, skip))
      .groupBy(sql`1`)

  const [rows, [matching], [everything], status, category, level, storefront] = await Promise.all([
    loadProductRows(db, {
      where: whereExcept(conditions),
      orderBy: orderFrom(query.sort, { name: products.name, price: priceMinSql, stock: stockTotalSql, createdAt: products.createdAt }, [desc(products.createdAt)]),
      limit: query.pageSize,
      offset: offsetOf(query.page, query.pageSize),
    }),
    db
      .select({ count: count() })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .leftJoin(storefrontProducts, eq(storefrontProducts.productId, products.id))
      .where(whereExcept(conditions)),
    db.select({ count: count() }).from(products),
    counted(products.status, "status"),
    counted(products.categoryId, "category"),
    counted(stockLevelColumn, "level"),
    counted(storefrontState, "storefront"),
  ])
  return {
    products: rows,
    total: matching?.count ?? 0,
    all: everything?.count ?? 0,
    facets: { status: toCounts(status), category: toCounts(category), level: toCounts(level), storefront: toCounts(storefront) },
  }
}

export const productsModule = new OpenAPIHono<AppEnv>()
  .openapi(listProductsRoute, async (c) => {
    const db = createDb(c.env.DB)
    const [list, summary] = await Promise.all([
      listProducts(db, c.req.valid("query")),
      db
        .select({
          units: sql<number>`coalesce(sum(case when stock_quantity > 0 then stock_quantity end), 0)`.mapWith(Number),
          value: sql<number>`coalesce(sum(case when stock_quantity > 0 then price * stock_quantity end), 0) / 100.0`.mapWith(Number),
        })
        .from(variants)
        .where(eq(variants.status, "active"))
        .get(),
    ])
    // Low and out count variants against their own threshold (a product's level is only the worst of them).
    const levelOf = variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)
    const levelCounts = await db
      .select({
        low: sql<number>`coalesce(sum(case when ${levelOf} = 'low' then 1 else 0 end), 0)`.mapWith(Number),
        out: sql<number>`coalesce(sum(case when ${levelOf} = 'out' then 1 else 0 end), 0)`.mapWith(Number),
      })
      .from(variants)
      .where(eq(variants.status, "active"))
      .get()
    return c.json({ ...list, summary: { units: summary?.units ?? 0, value: summary?.value ?? 0, low: levelCounts?.low ?? 0, out: levelCounts?.out ?? 0 } }, 200)
  })
  .openapi(getProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const product = await loadProductDetail(db, c.req.valid("param").id)
    if (!product) throw new NotFoundError("Product not found")
    return c.json({ product }, 200)
  })
  .openapi(createProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const id = await saveProduct(db, c.env.DB, null, c.req.valid("json"))
    return c.json({ id, ok: true }, 201)
  })
  .openapi(replaceProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    await saveProduct(db, c.env.DB, id, c.req.valid("json"))
    return c.json({ id, ok: true }, 200)
  })
  .openapi(patchProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    if (body.categoryId && !(await db.select({ id: categories.id }).from(categories).where(eq(categories.id, body.categoryId)).get())) {
      throw new NotFoundError("Category not found")
    }
    const sf = body.storefront
    if (sf?.slug !== undefined) {
      const slugTaken = await db
        .select({ id: storefrontProducts.id })
        .from(storefrontProducts)
        .where(and(eq(storefrontProducts.slug, sf.slug), ne(storefrontProducts.productId, id)))
        .get()
      if (slugTaken) throw new BadRequestError(`Slug "${sf.slug}" is already in use`, "SLUG_TAKEN")
    }
    const now = nowIso()
    const statements: BatchItem<"sqlite">[] = [
      db.update(products).set({ name: body.name, categoryId: body.categoryId, description: body.description, status: body.status, updatedAt: now }).where(eq(products.id, id)),
    ]
    if (sf) statements.push(storefrontUpdate(db, id, sf, now))
    await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
    return c.json({ id, ok: true }, 200)
  })
  .openapi(deleteProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    const usedByOrder = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .innerJoin(variants, eq(variants.id, orderItems.variantId))
      .where(eq(variants.productId, id))
      .get()
    if (usedByOrder) throw new ConflictError("This product belongs to existing orders and cannot be deleted. Archive it instead.", "HAS_ORDERS")
    await db.delete(products).where(eq(products.id, id))
    return c.json({ success: true, id }, 200)
  })
  .openapi(variantListRoute, async (c) => {
    const db = createDb(c.env.DB)
    const query = c.req.valid("query")
    const needle = query.barcode?.trim() || undefined
    const where = and(
      query.q ? search(query.q, [variants.sku, variants.barcode, products.name]) : undefined,
      needle ? eq(variants.barcode, needle) : undefined,
    )
    const [rows, [matching], [everything]] = await Promise.all([
      db
        .select({
          id: variants.id,
          productId: variants.productId,
          productName: products.name,
          sku: variants.sku,
          barcode: variants.barcode,
          stockQuantity: variants.stockQuantity,
          continueSelling: variants.continueSelling,
          status: variants.status,
        })
        .from(variants)
        .innerJoin(products, eq(products.id, variants.productId))
        .where(where)
        .orderBy(...orderFrom(query.sort, { name: products.name, sku: variants.sku, stock: variants.stockQuantity }, [asc(products.name), asc(variants.position)]))
        .limit(query.pageSize)
        .offset(offsetOf(query.page, query.pageSize)),
      db.select({ count: count() }).from(variants).innerJoin(products, eq(products.id, variants.productId)).where(where),
      db.select({ count: count() }).from(variants),
    ])
    const titles = await loadVariantTitles(db, rows.map((row) => row.id))
    return c.json(
      {
        rows: rows.map((row) => ({ ...row, titleBn: titles.get(row.id)?.bn ?? "", titleEn: titles.get(row.id)?.en ?? "" })),
        total: matching?.count ?? 0,
        all: everything?.count ?? 0,
        facets: {},
      },
      200,
    )
  })
  .openapi(stockMovementsRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const { variantId, page, pageSize } = c.req.valid("query")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    const where = and(eq(variants.productId, id), variantId ? eq(stockMovements.variantId, variantId) : undefined)
    const [movements, totalRow] = await Promise.all([
      db
        .select({
          id: stockMovements.id,
          variantId: stockMovements.variantId,
          sku: variants.sku,
          delta: stockMovements.delta,
          reason: stockMovements.reason,
          note: stockMovements.note,
          orderId: stockMovements.orderId,
          orderNumber: orders.orderNumber,
          actorName: user.name,
          createdAt: stockMovements.createdAt,
        })
        .from(stockMovements)
        .innerJoin(variants, eq(variants.id, stockMovements.variantId))
        .leftJoin(orders, eq(orders.id, stockMovements.orderId))
        .leftJoin(user, eq(user.id, stockMovements.actorUserId))
        .where(where)
        .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
        .limit(pageSize)
        .offset(offsetOf(page, pageSize)),
      db.select({ count: count() }).from(stockMovements).innerJoin(variants, eq(variants.id, stockMovements.variantId)).where(where).get(),
    ])
    const titles = await loadVariantTitles(db, [...new Set(movements.map((movement) => movement.variantId))])
    return c.json(
      {
        movements: movements.map((movement) => ({ ...movement, titleBn: titles.get(movement.variantId)?.bn ?? "", titleEn: titles.get(movement.variantId)?.en ?? "" })),
        total: totalRow?.count ?? 0,
        page,
        pageSize,
      },
      200,
    )
  })
  .openapi(productSummaryRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const product = await db.select({ id: products.id, categoryId: products.categoryId }).from(products).where(eq(products.id, id)).get()
    if (!product) throw new NotFoundError("Product not found")
    const now = new Date()
    // Sales count every order that was not cancelled or refunded; revenue is the line total before order level discounts.
    const sold = and(eq(variants.productId, id), notInArray(orders.orderStatus, ["cancelled", "refunded"]), gte(orders.placedAt, windowStartIso(now)))
    const day = sql<string>`substr(datetime(${orders.placedAt}, '+6 hours'), 1, 10)`
    const lineRevenue = sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPrice}), 0)`.mapWith(Number)
    const [daily, totals, stock, allCategories, recent] = await Promise.all([
      db
        .select({ date: day, units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`.mapWith(Number), revenue: lineRevenue })
        .from(orderItems)
        .innerJoin(variants, eq(variants.id, orderItems.variantId))
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(sold)
        .groupBy(day),
      db
        .select({
          orders: sql<number>`count(distinct ${orders.id})`.mapWith(Number),
          cost: sql<number>`coalesce(sum(case when ${orderItems.unitCost} is not null then ${orderItems.quantity} * ${orderItems.unitCost} end), 0)`.mapWith(Number),
          costedRevenue: sql<number>`coalesce(sum(case when ${orderItems.unitCost} is not null then ${orderItems.quantity} * ${orderItems.unitPrice} end), 0)`.mapWith(Number),
        })
        .from(orderItems)
        .innerJoin(variants, eq(variants.id, orderItems.variantId))
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(sold)
        .get(),
      db
        .select({
          onHand: sql<number>`coalesce(sum(case when ${variants.stockQuantity} > 0 then ${variants.stockQuantity} end), 0)`.mapWith(Number),
          retail: sql<number>`coalesce(sum(case when ${variants.stockQuantity} > 0 then ${variants.price} * ${variants.stockQuantity} end), 0)`.mapWith(Number),
          cost: sql<number | null>`sum(case when ${variants.stockQuantity} > 0 and ${variants.costPrice} is not null then ${variants.costPrice} * ${variants.stockQuantity} end)`,
        })
        .from(variants)
        .where(and(eq(variants.productId, id), eq(variants.status, "active")))
        .get(),
      db.select({ id: categories.id, parentId: categories.parentId, name: categories.name }).from(categories),
      db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          orderStatus: orders.orderStatus,
          customerName: orders.customerName,
          placedAt: orders.placedAt,
          quantity: sql<number>`sum(${orderItems.quantity})`.mapWith(Number),
          amount: sql<number>`sum(${orderItems.quantity} * ${orderItems.unitPrice})`.mapWith(Number),
        })
        .from(orderItems)
        .innerJoin(variants, eq(variants.id, orderItems.variantId))
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(eq(variants.productId, id))
        .groupBy(orders.id)
        .orderBy(desc(orders.placedAt))
        .limit(8),
    ])
    const filled = fillDays(daily, now)
    const revenue = filled.reduce((sum, row) => sum + row.revenue, 0)
    const cost = totals && totals.costedRevenue > 0 ? totals.cost : null
    return c.json(
      {
        days: summaryDays,
        sold: {
          units: filled.reduce((sum, row) => sum + row.units, 0),
          revenue: fromPaisa(revenue),
          orders: totals?.orders ?? 0,
          cost: fromPaisaOrNull(cost),
          // Margin only over the lines whose cost was known when they sold.
          marginPercent: cost === null || !totals ? null : marginPercent(totals.costedRevenue, totals.cost),
        },
        daily: filled.map((row) => ({ ...row, revenue: fromPaisa(row.revenue) })),
        stock: { onHand: stock?.onHand ?? 0, retailValue: fromPaisa(stock?.retail ?? 0), costValue: fromPaisaOrNull(stock?.cost ?? null) },
        categoryTrail: categoryTrail(allCategories, product.categoryId),
        recentOrders: recent.map((row) => ({ ...row, amount: fromPaisa(row.amount) })),
      },
      200,
    )
  })
  .openapi(stockReconciliationRoute, async (c) => {
    const db = createDb(c.env.DB)
    const ledger = sql<number>`coalesce((select sum(delta) from stock_movements m where m.variant_id = variants.id), 0)`
    const rows = await db
      .select({
        variantId: variants.id,
        productId: products.id,
        sku: variants.sku,
        name: products.name,
        stockQuantity: variants.stockQuantity,
        ledgerSum: ledger.mapWith(Number),
      })
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .where(sql`${variants.stockQuantity} <> ${ledger}`)
      .orderBy(asc(products.name))
    return c.json({ mismatches: rows.map((row) => ({ ...row, difference: row.stockQuantity - row.ledgerSum })) }, 200)
  })

