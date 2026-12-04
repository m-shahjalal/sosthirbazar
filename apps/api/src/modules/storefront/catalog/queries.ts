import { and, eq, type SQL, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { categories, products, storefrontProducts } from "../../../database/schema"
import { formatUnitLabel } from "./units"
import { CURRENCY, fromPaisa, fromPaisaOrNull } from "../../../lib/money"

// Table-qualified by hand (alias v): inside a sql template Drizzle drops the table name from column references
// in a single-table select, which would turn `v.product_id = products.id` into a comparison within one table.
const liveVariant = "v.product_id = products.id and v.status = 'active'"

export const sqlLive = sql.raw(liveVariant)

const defaultVariant = (column: string, join = "") =>
  sql.raw(`(select ${column} from variants v ${join} where ${liveVariant} order by v.position, v.created_at limit 1)`)

/** Image shown on product cards: the primary one, else the first by sort order. */
const cardImage = sql<string | null>`(
  select pi.url from product_images pi
  where pi.product_id = products.id
  order by pi.is_primary desc, pi.sort_order asc
  limit 1
)`

export const cardColumns = {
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

/** The visibility rule of the shop window, optionally narrowed further. */
export function publishedWhere(extra?: SQL) {
  return and(
    eq(storefrontProducts.status, "published"),
    eq(products.status, "active"),
    eq(categories.status, "active"),
    sql`exists (select 1 from variants v where ${sqlLive})`,
    extra,
  )
}

/** Published, active products in active categories that have a live variant, as storefront cards, optionally narrowed further. */
export function publishedProducts(db: Db, extra?: SQL) {
  return db
    .select({ ...cardColumns, seoKeywords: storefrontProducts.seoKeywords, canonicalUrl: storefrontProducts.canonicalUrl })
    .from(storefrontProducts)
    .innerJoin(products, eq(products.id, storefrontProducts.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(publishedWhere(extra))
}

type CardRow = Awaited<ReturnType<typeof publishedProducts>>[number]

/** The card as the API returns it: prices in taka and the default unit label in both languages. */
export function asCard(row: CardRow) {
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
export function parseAttrFilter(raw: string | undefined): Map<string, Set<string>> {
  const filter = new Map<string, Set<string>>()
  for (const pair of (raw ?? "").split(",")) {
    const [attributeId, valueId, extra] = pair.split(":")
    if (!attributeId || !valueId || extra !== undefined) continue
    filter.set(attributeId, (filter.get(attributeId) ?? new Set()).add(valueId))
  }
  return filter
}
