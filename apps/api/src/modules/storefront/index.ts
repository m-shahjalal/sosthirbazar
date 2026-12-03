import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"

import { and, asc, desc, eq, inArray, ne, type SQL, sql } from "drizzle-orm"

import { createDb, type Db } from "../../database/client"
import {
  addresses,
  attributes,
  attributeValues,
  categories,
  customers,
  deliveryZones,
  optionValues,
  options,
  orderEvents,
  orderItems,
  orders,
  payments,
  productAttributeValues,
  productImages,
  productOptions,
  products,
  stockMovements,
  storefrontProducts,
  units,
  variantOptionValues,
  variants,
} from "../../database/schema"
import { AppError, BadRequestError, ConflictError, NotFoundError } from "../../lib/app-errors"
import { evaluateDiscount } from "../../lib/discounts"
import { idempotencyKeyPattern } from "../../lib/idempotency"
import { CURRENCY, fromPaisa, fromPaisaOrNull, toPaisa } from "../../lib/money"
import { normalizeOrderNumber } from "../../lib/order-number"
import { normalizePhone } from "../../lib/phone"
import { placeOrder } from "../../lib/place-order"
import { limits } from "../../lib/rate-limit"
import { publicPaymentMethodSchema, readPublicPaymentMethods } from "../../lib/payment-methods"
import { listPayments, orderMoney } from "../../lib/payments"
import { readHomepage, readStoreProfile, readTracking } from "../../lib/settings"
import type { AppEnv } from "../../lib/types"
import { formatUnitLabel } from "../../lib/units"
import { readStorefrontOrder, storefrontOrderSchema } from "../../lib/storefront-order"
import { analyticsEventInput, recordStorefrontEvent } from "../../lib/storefront-analytics"
import { customerLoginEnabled } from "../../services/sms"
import { loadVariantTitles } from "../../lib/variants"
import { clientId, enforce, rateLimit } from "../../middleware/rate-limit"

const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  coverImage: z.string().nullable(),
  sortOrder: z.number(),
})

const deliveryZoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  deliveryFee: z.number(),
  freeDeliveryThreshold: z.number(),
  estimatedMinutes: z.number(),
})

const storefrontProductSchema = z.object({
  id: z.string(),
  productId: z.string(),
  slug: z.string(),
  name: z.string(),
  shortDescription: z.string().nullable(),
  description: z.string().nullable(),
  categoryId: z.string(),
  categoryName: z.string(),
  categorySlug: z.string(),
  /** The lowest price among the product's live variants. */
  priceFrom: z.number(),
  /** Compare-at price of the default variant (the first live one), when it is higher than its price. */
  compareAtPrice: z.number().nullable(),
  currency: z.string(),
  /** The default variant: what a card adds to the cart when the product has no choices. */
  defaultVariantId: z.string(),
  defaultUnitLabelBn: z.string(),
  defaultUnitLabelEn: z.string(),
  hasVariants: z.boolean(),
  inStock: z.boolean(),
  isOrganic: z.boolean(),
  isFeatured: z.boolean(),
  primaryImage: z.string().nullable(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  ogTitle: z.string().nullable(),
  ogDescription: z.string().nullable(),
  ogImage: z.string().nullable(),
})

const filterFacetSchema = z.object({
  id: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  values: z.array(z.object({ id: z.string(), labelBn: z.string(), labelEn: z.string(), count: z.number() })),
})

const storefrontVariantSchema = z.object({
  id: z.string(),
  titleBn: z.string(),
  titleEn: z.string(),
  price: z.number(),
  compareAtPrice: z.number().nullable(),
  unitLabelBn: z.string(),
  unitLabelEn: z.string(),
  inStock: z.boolean(),
  approximateWeight: z.boolean(),
  continueSelling: z.boolean(),
  /** Units on hand (never negative); the page uses it for "only N left". */
  stockQuantity: z.number(),
  imageId: z.string().nullable(),
  imageUrl: z.string().nullable(),
  optionValues: z.array(z.object({ optionId: z.string(), valueId: z.string() })),
})

const getCatalogRoute = createRoute({
  method: "get",
  path: "/catalog",
  tags: ["Storefront"],
  request: {
    query: z.object({
      category: z.string().optional(),
      q: z.string().optional(),
      deals: z.enum(["true", "false"]).optional(),
      sort: z
        .enum(["featured", "price_asc", "price_desc", "discount"])
        .optional(),
      attr: z
        .string()
        .max(1000)
        .optional()
        .openapi({ description: "Attribute filters: attributeId:valueId pairs, comma separated. Values of one attribute match any, attributes match all." }),
    }),
  },
  responses: {
    200: {
      description: "Published storefront catalog",
      content: {
        "application/json": {
          schema: z.object({
            categories: z.array(categorySchema),
            deliveryZones: z.array(deliveryZoneSchema),
            products: z.array(storefrontProductSchema),
            facets: z.object({ attributes: z.array(filterFacetSchema) }),
          }),
        },
      },
    },
  },
})

const getProductDetailRoute = createRoute({
  method: "get",
  path: "/products/{slug}",
  tags: ["Storefront"],
  request: {
    params: z.object({
      slug: z.string(),
    }),
  },
  responses: {
    200: {
      description: "Storefront product detail",
      content: {
        "application/json": {
          schema: z.object({
            product: storefrontProductSchema.extend({
              images: z.array(
                z.object({
                  id: z.string(),
                  url: z.string(),
                  altText: z.string().nullable(),
                  isPrimary: z.boolean(),
                })
              ),
              options: z.array(
                z.object({
                  id: z.string(),
                  nameBn: z.string(),
                  nameEn: z.string(),
                  values: z.array(z.object({ id: z.string(), labelBn: z.string(), labelEn: z.string() })),
                }),
              ),
              variants: z.array(storefrontVariantSchema),
              attributes: z.array(
                z.object({ id: z.string(), nameBn: z.string(), nameEn: z.string(), valueId: z.string(), labelBn: z.string(), labelEn: z.string() }),
              ),
              seoKeywords: z.string().nullable(),
              canonicalUrl: z.string().nullable(),
            }),
            relatedProducts: z.array(storefrontProductSchema),
          }),
        },
      },
    },
  },
})

const createOrderSchema = z.object({
  customerName: z.string().min(2),
  customerPhone: z.string().min(10).max(30),
  discountCode: z.string().trim().min(1).max(40).optional(),
  deliveryZoneId: z.string(),
  deliveryAddress: z.string().min(5),
  notes: z.string().optional(),
  /** Defaults to cash on delivery. A manual method (bKash, Nagad, ...) also needs the sender number and the TrxID. */
  payment: z
    .object({
      method: z.string().min(1).max(32),
      senderNumber: z.string().max(30).optional(),
      transactionId: z.string().max(60).optional(),
    })
    .optional(),
  items: z
    .array(
      // Strict: the old `productId` shape is refused, items are variants now.
      z.strictObject({
        variantId: z.string(),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1)
    .max(100),
})

const placedOrderSchema = z.object({
  orderNumber: z.string(),
  totalAmount: z.number(),
  deliveryFee: z.number(),
  discountAmount: z.number(),
  subtotalAmount: z.number(),
  paymentFee: z.number(),
  payment: z.object({ method: z.string(), status: z.literal("pending") }),
})

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })

const postOrderRoute = createRoute({
  method: "post",
  path: "/orders",
  tags: ["Storefront"],
  request: {
    headers: z.object({
      "idempotency-key": z.string().optional().openapi({ description: "Required. One value per checkout attempt (16 to 64 letters, digits, - or _). A repeat of the same request returns the first order (200)." }),
    }),
    body: {
      content: {
        "application/json": {
          schema: createOrderSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Replay of an earlier placement with the same Idempotency-Key and body: the original order",
      content: { "application/json": { schema: placedOrderSchema } },
    },
    201: {
      description: "Order created",
      content: { "application/json": { schema: placedOrderSchema } },
    },
    400: { description: "Invalid phone, promo code, zone, product, payment method, sender number or TrxID", content: { "application/json": { schema: errorSchema } } },
    409: { description: "Out of stock, promo code used up, DUPLICATE_TRANSACTION (the TrxID was already used), IDEMPOTENCY_KEY_REUSED (same key, different body) or IN_PROGRESS", content: { "application/json": { schema: errorSchema } } },
    429: { description: "RATE_LIMITED: too many orders from this client or for this phone. Retry-After says how long to wait.", content: { "application/json": { schema: errorSchema } } },
  },
})

const getOrderRoute = createRoute({
  method: "get",
  path: "/orders/{orderNumber}",
  tags: ["Storefront"],
  request: {
    params: z.object({
      orderNumber: z.string(),
    }),
    query: z.object({
      phone: z.string().openapi({ description: "The phone number the order was placed with" }),
    }),
  },
  responses: {
    200: {
      description: "Order tracking details",
      content: { "application/json": { schema: storefrontOrderSchema } },
    },
  },
})

// Table-qualified by hand (alias v): inside a sql template Drizzle drops the table name from column references
// in a single-table select, which would turn `v.product_id = products.id` into a comparison within one table.
const liveVariant = "v.product_id = products.id and v.status = 'active'"
const sqlLive = sql.raw(liveVariant)
const defaultVariant = (column: string, join = "") =>
  sql.raw(`(select ${column} from variants v ${join} where ${liveVariant} order by v.position, v.created_at limit 1)`)

/** Image shown on product cards: the primary one, else the first by sort order. */
const cardImage = sql<string | null>`(
  select pi.url from product_images pi
  where pi.product_id = products.id
  order by pi.is_primary desc, pi.sort_order asc
  limit 1
)`

const cardColumns = {
  id: storefrontProducts.id,
  productId: products.id,
  slug: storefrontProducts.slug,
  name: sql<string>`coalesce(${storefrontProducts.displayTitle}, ${products.name})`,
  shortDescription: storefrontProducts.shortDescription,
  description: products.description,
  categoryId: categories.id,
  categoryName: categories.name,
  categorySlug: categories.slug,
  priceFrom: sql<number>`(select min(v.price) from variants v where ${sqlLive})`.mapWith(Number),
  compareAtPrice: sql<number | null>`${defaultVariant("case when v.compare_at_price > v.price then v.compare_at_price end")}`,
  defaultVariantId: sql<string>`${defaultVariant("v.id")}`,
  defaultUnitQuantity: sql<number>`${defaultVariant("v.unit_quantity")}`.mapWith(Number),
  defaultSymbolBn: sql<string>`${defaultVariant("u.symbol_bn", "join units u on u.id = v.unit_id")}`,
  defaultSymbolEn: sql<string>`${defaultVariant("u.symbol_en", "join units u on u.id = v.unit_id")}`,
  hasVariants: sql<boolean>`(select count(*) from variants v where ${sqlLive}) > 1`.mapWith(Boolean),
  inStock: sql<boolean>`exists (select 1 from variants v where ${sqlLive} and (v.stock_quantity > 0 or v.continue_selling = 1))`.mapWith(Boolean),
  isOrganic: products.isOrganic,
  isFeatured: storefrontProducts.isFeatured,
  primaryImage: cardImage,
  seoTitle: storefrontProducts.seoTitle,
  seoDescription: storefrontProducts.seoDescription,
  ogTitle: storefrontProducts.ogTitle,
  ogDescription: storefrontProducts.ogDescription,
  ogImage: storefrontProducts.ogImage,
}

/** Published, active products in active categories that have a live variant, as storefront cards, optionally narrowed further. */
function publishedProducts(db: Db, extra?: SQL) {
  return db
    .select({ ...cardColumns, seoKeywords: storefrontProducts.seoKeywords, canonicalUrl: storefrontProducts.canonicalUrl })
    .from(storefrontProducts)
    .innerJoin(products, eq(products.id, storefrontProducts.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(
      and(
        eq(storefrontProducts.status, "published"),
        eq(products.status, "active"),
        eq(categories.status, "active"),
        sql`exists (select 1 from variants v where ${sqlLive})`,
        extra,
      ),
    )
}

type CardRow = Awaited<ReturnType<typeof publishedProducts>>[number]

/** The card as the API returns it: prices in taka and the default unit label in both languages. */
function asCard(row: CardRow) {
  const { defaultUnitQuantity, defaultSymbolBn, defaultSymbolEn, ...rest } = row
  const symbols = { symbolBn: defaultSymbolBn, symbolEn: defaultSymbolEn }
  return {
    ...rest,
    currency: CURRENCY,
    priceFrom: fromPaisa(row.priceFrom),
    compareAtPrice: fromPaisaOrNull(row.compareAtPrice),
    defaultUnitLabelBn: formatUnitLabel(defaultUnitQuantity, symbols, "bn"),
    defaultUnitLabelEn: formatUnitLabel(defaultUnitQuantity, symbols, "en"),
  }
}

/** `attr=1:2,1:3,4:5` into attributeId -> valueIds. Malformed pairs are ignored. */
function parseAttrFilter(raw: string | undefined): Map<string, Set<string>> {
  const filter = new Map<string, Set<string>>()
  for (const pair of (raw ?? "").split(",")) {
    const [attributeId, valueId, extra] = pair.split(":")
    if (!attributeId || !valueId || extra !== undefined) continue
    filter.set(attributeId, (filter.get(attributeId) ?? new Set()).add(valueId))
  }
  return filter
}

const storefront = new OpenAPIHono<AppEnv>()
// Public endpoints that can be hammered: per client. Ordering is limited inside the handler (per client and per phone).
storefront.use("/discounts/validate", rateLimit("validate", limits.validate))
storefront.use("/orders/:orderNumber", rateLimit("lookup", limits.lookup))
storefront.use("/analytics/events", rateLimit("analytics", limits.analytics))

export const storefrontModule = storefront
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
    if (q && q.trim()) {
      const needle = q.trim().toLowerCase()
      list = list.filter((p) =>
        `${p.name} ${p.shortDescription ?? ""} ${p.description ?? ""}`.toLowerCase().includes(needle)
      )
    }

    // Attribute filters: values of one attribute match any, different attributes must all match. The facet
    // counts of an attribute leave its own selection out, so picking "Bangladesh" still shows what "India" would add.
    const valueOf = new Map<string, Map<string, string>>()
    for (const row of assigned) valueOf.set(row.productId, (valueOf.get(row.productId) ?? new Map()).set(row.attributeId, row.valueId))
    const selected = parseAttrFilter(attr)
    const matches = (productId: string, skip?: string) =>
      [...selected].every(([attributeId, values]) => attributeId === skip || values.has(valueOf.get(productId)?.get(attributeId) ?? ""))
    const facets = filterAttributes
      .map((attribute) => {
        const counts = new Map<string, number>()
        for (const product of list) {
          const valueId = valueOf.get(product.productId)?.get(attribute.id)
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
  .openapi(postOrderRoute, async (c) => {
    const body = c.req.valid("json")
    const key = c.req.header("idempotency-key")
    if (!key || !idempotencyKeyPattern.test(key)) {
      throw new BadRequestError("Send an Idempotency-Key header (16 to 64 letters, digits, - or _), one per checkout attempt.", "IDEMPOTENCY_KEY_REQUIRED")
    }
    const headers = c.req.raw.headers
    const { replayed, order } = await placeOrder(
      {
        d1: c.env.DB,
        channel: "storefront",
        actorUserId: null,
        idempotencyKey: key,
        // Only a request that is going to create an order counts: a replay of the same key never does.
        beforePlace: async (phone) => {
          await enforce(c.env, headers, { bucket: `order:ip:${clientId(headers)}`, ...limits.orderClient })
          await enforce(c.env, headers, { bucket: `order:phone:${phone}`, ...limits.orderPhone })
        },
      },
      body,
    )
    return c.json(
      {
        orderNumber: order.orderNumber,
        subtotalAmount: fromPaisa(order.subtotalAmount),
        deliveryFee: fromPaisa(order.deliveryFee),
        discountAmount: fromPaisa(order.discountAmount),
        totalAmount: fromPaisa(order.totalAmount),
        paymentFee: fromPaisa(order.paymentFee),
        payment: order.payment,
      },
      replayed ? 200 : 201,
    )
  })
  .openapi(getOrderRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { orderNumber } = c.req.valid("param")
    const { phone } = c.req.valid("query")

    // An order number alone is not a credential: the phone must match, and a mismatch looks like "not found".
    // An unknown number, a wrong phone and a malformed phone all end in the same 404 with the same body, so nothing leaks.
    const normalized = normalizePhone(phone)
    const order = normalized ? await readStorefrontOrder(db, and(eq(orders.orderNumber, normalizeOrderNumber(orderNumber)), eq(orders.customerPhone, normalized))) : null
    if (!order) throw new NotFoundError("Order not found")
    return c.json(order, 200)
  })
  .openapi(
    createRoute({
      method: "get",
      path: "/settings",
      tags: ["Storefront"],
      responses: {
        200: {
          description: "Public storefront CMS and tracking pixel configuration",
          content: {
            "application/json": {
              schema: z.object({
                homepage: z.record(z.string(), z.unknown()),
                store: z.object({
                  name: z.string(),
                  hotline: z.string(),
                  email: z.string(),
                  address: z.string(),
                  city: z.string(),
                  country: z.string(),
                }),
                paymentMethods: z.array(publicPaymentMethodSchema),
                /** Whether customers can sign in with an SMS code (spec 005). */
                customerLogin: z.boolean(),
                tracking: z.object({
                  metaPixelId: z.string(),
                  metaEnabled: z.boolean(),
                  trackPageView: z.boolean(),
                  trackViewContent: z.boolean(),
                  trackAddToCart: z.boolean(),
                  trackInitiateCheckout: z.boolean(),
                  trackPurchase: z.boolean(),
                  googleAnalyticsId: z.string(),
                }),
              }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const [homepage, tracking, store, paymentMethods] = await Promise.all([readHomepage(db), readTracking(db), readStoreProfile(db), readPublicPaymentMethods(db)])
      // Not cached at the edge (middleware/cache.ts): a few single-row reads, and an admin save
      // must show on the next storefront load.
      return c.json(
        {
          homepage,
          paymentMethods,
          customerLogin: customerLoginEnabled(c.env),
          store: { name: store.storeName, hotline: store.hotline, email: store.email, address: store.address, city: store.city, country: store.country },
          tracking: {
            metaPixelId: tracking.metaPixelId,
            metaEnabled: tracking.metaEnabled,
            trackPageView: tracking.events.PageView,
            trackViewContent: tracking.events.ViewContent,
            trackAddToCart: tracking.events.AddToCart,
            trackInitiateCheckout: tracking.events.InitiateCheckout,
            trackPurchase: tracking.events.Purchase,
            googleAnalyticsId: tracking.googleAnalyticsId,
          },
        },
        200
      )
    }
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/discounts/validate",
      tags: ["Storefront"],
      request: {
        body: {
          content: {
            "application/json": {
              schema: z.object({
                code: z.string().min(1),
                subtotal: z.number().min(0),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: "Validate promo code against subtotal",
          content: {
            "application/json": {
              schema: z.object({
                valid: z.boolean(),
                code: z.string(),
                name: z.string().optional(),
                type: z.string().optional(),
                discountAmount: z.number(),
                freeDelivery: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const { code, subtotal } = c.req.valid("json")
      const result = await evaluateDiscount(db, code, toPaisa(subtotal))

      if (!result.valid) {
        return c.json(
          { valid: false, code: result.code, discountAmount: 0, freeDelivery: false, message: result.message },
          200
        )
      }
      return c.json(
        {
          valid: true,
          code: result.code,
          name: result.discount.name,
          type: result.discount.type,
          discountAmount: fromPaisa(result.discountAmount),
          freeDelivery: result.freeDelivery,
          message: "প্রোমো কোড সফলভাবে প্রয়োগ হয়েছে",
        },
        200
      )
    }
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/analytics/events",
      tags: ["Storefront"],
      request: {
        body: {
          content: {
            "application/json": { schema: analyticsEventInput },
          },
        },
      },
      responses: {
        202: {
          description: "Storefront analytics event recorded",
          content: { "application/json": { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    async (c) => {
      await recordStorefrontEvent(createDb(c.env.DB), c.req.valid("json"))
      return c.json({ ok: true }, 202)
    },
  )
