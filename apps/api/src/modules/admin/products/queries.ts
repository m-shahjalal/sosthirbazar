import { asc, count, desc, eq, inArray, type SQL, sql } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import type { Db } from "../../../database/client"
import { categories, options, optionValues, productAttributeValues, productImages, productOptions, products, storefrontProducts, variantOptionValues, variants } from "../../../database/schema"
import { anyOf, csv, offsetOf, orderFrom, searchProducts, toCounts, whereExcept } from "../../../lib/list"
import { loadVariantTitles, productLevelSql } from "./variants"
import { type ProductListQuery, productRowSchema } from "./schema"
import { fromPaisa, fromPaisaOrNull } from "../../../lib/money"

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
        seoKeywords: storefrontProducts.seoKeywords,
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

export const levelOf = (total: number): "in" | "low" | "out" => (total <= 0 ? "out" : total <= 10 ? "low" : "in")

export async function loadProductDetail(db: Db, id: string) {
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

/** json_each over a bound JSON array: one parameter however many rows. */
export const rowsOf = (rows: unknown[]) => sql`json_each(${JSON.stringify(rows)})`

export async function listProducts(db: Db, query: ProductListQuery) {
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
