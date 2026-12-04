import type { BatchItem } from "drizzle-orm/batch"
import type { D1Database } from "@cloudflare/workers-types"
import { and, asc, eq, ne, type SQL, sql } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import type { Db } from "../../../database/client"
import { rawBatchItem } from "../../../database/raw-batch"
import { categories, defaultLowStockThreshold, productAttributeValues, productImages, productOptions, products, storefrontProducts, variantOptionValues, variants } from "../../../database/schema"
import { BadRequestError, ConflictError } from "../../../lib/app-errors"
import { toPaisa, toPaisaOrNull } from "../../../lib/money"
import { nowIso } from "../../../lib/time"
import { checkVariantSet } from "./variants"
import { rowsOf } from "./queries"
import { type ProductBody, storefrontBody } from "./schema"
import { assertCodesFree, field, generateSku, inJson, uniqueStorefrontSlug, validateAgainstDatabase, variantMessages } from "./validation"

type ExistingVariant = {
  id: string
  sku: string
  stockQuantity: number
  continueSelling: boolean
  orderCount: number
  status: string
  optionValues: { optionId: string; valueId: string }[]
}

export async function saveProduct(db: Db, d1: D1Database, id: string | null, body: ProductBody): Promise<string> {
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

export function storefrontUpdate(db: Db, productId: string, sf: z.infer<typeof storefrontBody>, now: string) {
  return db
    .update(storefrontProducts)
    .set({
      slug: sf.slug,
      status: sf.status,
      publishedAt: sf.status === "published" ? now : undefined,
      isFeatured: sf.isFeatured,
      seoTitle: sf.seoTitle,
      seoDescription: sf.seoDescription,
      seoKeywords: sf.seoKeywords,
      ogTitle: sf.ogTitle,
      ogDescription: sf.ogDescription,
      ogImage: sf.ogImage,
      updatedAt: now,
    })
    .where(eq(storefrontProducts.productId, productId))
}

// ─── Routes ────────────────────────────────────────────────────────────────
