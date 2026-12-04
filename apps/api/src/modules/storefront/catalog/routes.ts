import { OpenAPIHono } from "@hono/zod-openapi"
import { and, asc, desc, eq, inArray, ne, type SQL, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { attributes, attributeValues, categories, deliveryZones, options, optionValues, productAttributeValues, productImages, productOptions, products, storefrontProducts, units, variantOptionValues, variants } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import { csv, searchProducts } from "../../../lib/list"
import { descendantIds, pageCount } from "./listing"
import type { AppEnv } from "../../../lib/types"
import { formatUnitLabel } from "./units"
import { loadVariantTitles } from "../../admin/products/variants"
import { indexCategories, ownVisibleCounts, readCategoryRows } from "./visibility"
import { asCard, cardColumns, parseAttrFilter, publishedProducts, publishedWhere, sqlLive } from "./queries"
import { getCatalogRoute, getProductDetailRoute, getProductListRoute } from "./schema"
import { fromPaisa, toPaisa } from "../../../lib/money"

export const catalogRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getCatalogRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { category, q, deals, sort, attr } = c.req.valid("query")

    const [categoryRows, zoneRows, productRows, filterAttributes, filterValues, assigned] = await Promise.all([
      db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          coverImage: categories.coverImage,
          sortOrder: categories.sortOrder,
        })
        .from(categories)
        .where(eq(categories.status, "active"))
        .orderBy(asc(categories.sortOrder)),
      db
        .select({
          id: deliveryZones.id,
          name: deliveryZones.name,
          city: deliveryZones.city,
          deliveryFee: deliveryZones.deliveryFee,
          freeDeliveryThreshold: deliveryZones.freeDeliveryThreshold,
          estimatedMinutes: deliveryZones.estimatedMinutes,
        })
        .from(deliveryZones)
        .where(eq(deliveryZones.status, "active")),
      publishedProducts(db).orderBy(asc(storefrontProducts.sortOrder)),
      db
        .select({ id: attributes.id, nameBn: attributes.nameBn, nameEn: attributes.nameEn })
        .from(attributes)
        .where(eq(attributes.isFilter, true))
        .orderBy(asc(attributes.sortOrder), asc(attributes.nameEn)),
      db
        .select({ id: attributeValues.id, attributeId: attributeValues.attributeId, labelBn: attributeValues.labelBn, labelEn: attributeValues.labelEn })
        .from(attributeValues)
        .innerJoin(attributes, eq(attributes.id, attributeValues.attributeId))
        .where(eq(attributes.isFilter, true))
        .orderBy(asc(attributeValues.sortOrder), asc(attributeValues.labelEn)),
      db
        .select({ productId: productAttributeValues.productId, attributeId: productAttributeValues.attributeId, valueId: productAttributeValues.attributeValueId })
        .from(productAttributeValues)
        .innerJoin(attributes, eq(attributes.id, productAttributeValues.attributeId))
        .where(eq(attributes.isFilter, true)),
    ])

    let list = productRows
    if (category && category !== "all") {
      list = list.filter((p) => p.categorySlug === category)
    }
    if (deals === "true") {
      list = list.filter((p) => p.compareAtPrice !== null)
    }
    if (q?.trim()) {
      const needle = q.trim().toLowerCase()
      list = list.filter((p) =>
        `${p.name} ${p.shortDescription ?? ""} ${p.description ?? ""}`.toLowerCase().includes(needle)
      )
    }

    // Attribute filters: values of one attribute match any, different attributes must all match. The facet
    // counts of an attribute leave its own selection out, so picking "Bangladesh" still shows what "India" would add.
    const valueByProduct = new Map<string, Map<string, string>>()
    for (const row of assigned) valueByProduct.set(row.productId, (valueByProduct.get(row.productId) ?? new Map()).set(row.attributeId, row.valueId))
    const selected = parseAttrFilter(attr)
    const matches = (productId: string, skip?: string) =>
      [...selected].every(([attributeId, values]) => attributeId === skip || values.has(valueByProduct.get(productId)?.get(attributeId) ?? ""))
    const facets = filterAttributes
      .map((attribute) => {
        const counts = new Map<string, number>()
        for (const product of list) {
          const valueId = valueByProduct.get(product.productId)?.get(attribute.id)
          if (valueId && matches(product.productId, attribute.id)) counts.set(valueId, (counts.get(valueId) ?? 0) + 1)
        }
        return {
          ...attribute,
          values: filterValues
            .filter((value) => value.attributeId === attribute.id && ((counts.get(value.id) ?? 0) > 0 || selected.get(attribute.id)?.has(value.id)))
            .map(({ attributeId: _owner, ...value }) => ({ ...value, count: counts.get(value.id) ?? 0 })),
        }
      })
      .filter((attribute) => attribute.values.length > 0)
    list = list.filter((p) => matches(p.productId))

    const saving = (p: (typeof list)[number]) => (p.compareAtPrice ? p.compareAtPrice - p.priceFrom : 0)
    if (sort === "price_asc") list.sort((a, b) => a.priceFrom - b.priceFrom)
    else if (sort === "price_desc") list.sort((a, b) => b.priceFrom - a.priceFrom)
    else if (sort === "discount") list.sort((a, b) => saving(b) - saving(a))
    else list.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))

    c.set("cacheTags", ["catalog", "category-tree"])
    return c.json(
      {
        categories: categoryRows,
        deliveryZones: zoneRows.map((zone) => ({
          ...zone,
          deliveryFee: fromPaisa(zone.deliveryFee),
          freeDeliveryThreshold: fromPaisa(zone.freeDeliveryThreshold),
        })),
        products: list.map(asCard),
        facets: { attributes: facets },
      },
      200,
    )
  })
  .openapi(getProductListRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { category, q, deals, slugs, sort, page, pageSize, price_min, price_max, in_stock, collection } = c.req.valid("query")

    const conditions: (SQL | undefined)[] = []
    if (category && category !== "all") {
      const index = indexCategories(await readCategoryRows(db), await ownVisibleCounts(db))
      const root = [...index.byId.values()].find((row) => row.slug === category)
      const ids = root ? descendantIds(index.children, root.id) : []
      // An unknown category is an empty page, not an error: a stale link should show "nothing here".
      conditions.push(ids.length > 0 ? inArray(products.categoryId, ids) : sql`0 = 1`)
    }
    if (deals === "true") conditions.push(sql`${cardColumns.compareAtPrice} is not null`)
    const effectivePrice = sql`(select min(v.price) from variants v where ${sqlLive})`
    if (price_min !== undefined) conditions.push(sql`${effectivePrice} >= ${toPaisa(price_min)}`)
    if (price_max !== undefined) conditions.push(sql`${effectivePrice} <= ${toPaisa(price_max)}`)
    if (in_stock === "1") conditions.push(sql`${cardColumns.inStock} = 1`)
    if (collection) {
      conditions.push(
        sql`exists (select 1 from collection_products cp join collections col on col.id = cp.collection_id where cp.product_id = ${products.id} and col.slug = ${collection} and col.status = 'active')`,
      )
    }
    if (slugs !== undefined) {
      const wanted = csv(slugs).slice(0, 60)
      conditions.push(wanted.length > 0 ? inArray(storefrontProducts.slug, wanted) : sql`0 = 1`)
    }
    conditions.push(searchProducts(q, products.id))
    const extra = and(...conditions)

    const priceFrom = sql`(select min(v.price) from variants v where ${sqlLive})`
    const saving = sql`coalesce(${cardColumns.compareAtPrice} - ${priceFrom}, 0)`
    const order =
      sort === "price_asc"
        ? [asc(priceFrom)]
        : sort === "price_desc"
          ? [desc(priceFrom)]
          : sort === "discount"
            ? [desc(saving)]
            : [desc(storefrontProducts.isFeatured)]

    const [totalRow, rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)`.mapWith(Number) })
        .from(storefrontProducts)
        .innerJoin(products, eq(products.id, storefrontProducts.productId))
        .innerJoin(categories, eq(categories.id, products.categoryId))
        .where(publishedWhere(extra))
        .get(),
      publishedProducts(db, extra)
        .orderBy(...order, asc(storefrontProducts.sortOrder), asc(storefrontProducts.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ])
    const total = totalRow?.count ?? 0
    c.set("cacheTags", ["catalog", "category-tree"])
    return c.json({ products: rows.map(asCard), total, page, pageSize, pageCount: pageCount(total, pageSize) }, 200)
  })
  .openapi(getProductDetailRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { slug } = c.req.valid("param")

    const row = await publishedProducts(db, eq(storefrontProducts.slug, slug)).get()
    if (!row) throw new NotFoundError("Product not found")

    const [images, related, variantRows, optionRows, valueRows, attributeRows] = await Promise.all([
      db
        .select({
          id: productImages.id,
          url: productImages.url,
          altText: productImages.altText,
          isPrimary: productImages.isPrimary,
        })
        .from(productImages)
        .where(eq(productImages.productId, row.productId))
        .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder)),
      publishedProducts(db, and(eq(products.categoryId, row.categoryId), ne(products.id, row.productId)))
        .orderBy(asc(storefrontProducts.sortOrder))
        .limit(4),
      db
        .select({
          id: variants.id,
          sku: variants.sku,
          price: variants.price,
          compareAtPrice: variants.compareAtPrice,
          unitQuantity: variants.unitQuantity,
          symbolBn: units.symbolBn,
          symbolEn: units.symbolEn,
          stockQuantity: variants.stockQuantity,
          continueSelling: variants.continueSelling,
          approximateWeight: variants.approximateWeight,
          imageId: variants.imageId,
        })
        .from(variants)
        .innerJoin(units, eq(units.id, variants.unitId))
        .where(and(eq(variants.productId, row.productId), eq(variants.status, "active")))
        .orderBy(asc(variants.position), asc(variants.createdAt)),
      db
        .select({ id: options.id, nameBn: options.nameBn, nameEn: options.nameEn })
        .from(productOptions)
        .innerJoin(options, eq(options.id, productOptions.optionId))
        .where(eq(productOptions.productId, row.productId))
        .orderBy(asc(productOptions.position)),
      db
        .select({ variantId: variantOptionValues.variantId, optionId: variantOptionValues.optionId, valueId: variantOptionValues.optionValueId })
        .from(variantOptionValues)
        .innerJoin(variants, eq(variants.id, variantOptionValues.variantId))
        .where(and(eq(variants.productId, row.productId), eq(variants.status, "active"))),
      db
        .select({ id: attributes.id, nameBn: attributes.nameBn, nameEn: attributes.nameEn, valueId: attributeValues.id, labelBn: attributeValues.labelBn, labelEn: attributeValues.labelEn })
        .from(productAttributeValues)
        .innerJoin(attributes, eq(attributes.id, productAttributeValues.attributeId))
        .innerJoin(attributeValues, eq(attributeValues.id, productAttributeValues.attributeValueId))
        .where(eq(productAttributeValues.productId, row.productId))
        .orderBy(asc(attributes.sortOrder)),
    ])
    const titles = await loadVariantTitles(db, variantRows.map((variant) => variant.id))
    const usedValueIds = [...new Set(valueRows.map((value) => value.valueId))]
    const valueLabels = usedValueIds.length
      ? await db
          .select({ id: optionValues.id, optionId: optionValues.optionId, labelBn: optionValues.labelBn, labelEn: optionValues.labelEn })
          .from(optionValues)
          .where(sql`${optionValues.id} in (select value from json_each(${JSON.stringify(usedValueIds)}))`)
          .orderBy(asc(optionValues.sortOrder), asc(optionValues.labelEn))
      : []
    const imageUrl = new Map(images.map((image) => [image.id, image.url]))

    c.set("cacheTags", ["catalog", `product:${row.productId}`])
    return c.json(
      {
        product: {
          ...asCard(row),
          images,
          options: optionRows.map((option) => ({
            ...option,
            values: valueLabels.filter((value) => value.optionId === option.id).map(({ optionId: _owner, ...value }) => value),
          })),
          variants: variantRows.map((variant) => ({
            id: variant.id,
            sku: variant.sku,
            titleBn: titles.get(variant.id)?.bn ?? "",
            titleEn: titles.get(variant.id)?.en ?? "",
            price: fromPaisa(variant.price),
            compareAtPrice: variant.compareAtPrice !== null && variant.compareAtPrice > variant.price ? fromPaisa(variant.compareAtPrice) : null,
            unitLabelBn: formatUnitLabel(variant.unitQuantity, variant, "bn"),
            unitLabelEn: formatUnitLabel(variant.unitQuantity, variant, "en"),
            inStock: variant.stockQuantity > 0 || variant.continueSelling,
            approximateWeight: variant.approximateWeight,
            continueSelling: variant.continueSelling,
            stockQuantity: Math.max(0, variant.stockQuantity),
            imageId: variant.imageId,
            imageUrl: variant.imageId ? (imageUrl.get(variant.imageId) ?? null) : null,
            optionValues: valueRows.filter((value) => value.variantId === variant.id).map(({ optionId, valueId }) => ({ optionId, valueId })),
          })),
          attributes: attributeRows,
        },
        relatedProducts: related.map(asCard),
      },
      200,
    )
  })
