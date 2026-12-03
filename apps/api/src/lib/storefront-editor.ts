import { z } from "@hono/zod-openapi"
import { and, asc, eq, inArray, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import type { Db } from "../database/client"
import {
  categories,
  collectionProducts,
  collections,
  products,
  socialPlatforms,
  storeProfile,
  storeSeo,
  storeSocialLinks,
  storefrontHeroImages,
  storefrontHomepage,
  storefrontProducts,
  storefrontNavCategories,
} from "../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "./app-errors"
import { fromPaisa } from "./money"
import { orderTotalSql } from "./payments"
import { dhakaDate, dhakaDayOf, nowIso } from "./time"
import { productLevelSql } from "./variants"

/**
 * The admin "Storefront" page: home page hero and top badge, header navigation categories, collections, store information
 * and SEO. Every writer is one D1 batch. Reads build the whole page from a handful of queries.
 */

export const NAV_CATEGORIES_MAX = 5
export const HERO_IMAGES_MAX = 5

const rawBatch = (items: BatchItem<"sqlite">[]) => items as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]
const link = z
  .string()
  .trim()
  .max(300)
  .refine((value) => value === "" || /^\/(?!\/)/.test(value) || /^https:\/\//.test(value), "Use a path like /c/rice or an https link")

/* -------------------------------------------------------------------- hero */

export const heroSchema = z.object({
  announcementEnabled: z.boolean(),
  announcementText: z.string().trim().max(200),
  announcementHref: link,
  heroBadge: z.string().trim().max(80),
  heroTitle: z.string().trim().max(120),
  heroSubtitle: z.string().trim().max(400),
  heroCtaLabel: z.string().trim().max(40),
  heroCtaHref: link,
  images: z.array(z.object({ url: z.string().trim().min(1).max(500), alt: z.string().trim().max(160) })).max(HERO_IMAGES_MAX),
})
export type HeroInput = z.infer<typeof heroSchema>

export async function readHero(db: Db): Promise<HeroInput> {
  const [row, images] = await Promise.all([
    db.select().from(storefrontHomepage).where(eq(storefrontHomepage.id, 1)).get(),
    db.select().from(storefrontHeroImages).orderBy(asc(storefrontHeroImages.position)),
  ])
  return {
    announcementEnabled: row?.announcementEnabled ?? true,
    announcementText: row?.announcementText ?? "",
    announcementHref: row?.announcementHref ?? "",
    heroBadge: row?.heroBadge ?? "",
    heroTitle: row?.heroTitle ?? "",
    heroSubtitle: row?.heroSubtitle ?? "",
    heroCtaLabel: row?.heroCtaLabel ?? "",
    heroCtaHref: row?.heroCtaHref ?? "",
    images: images.map((image) => ({ url: image.imageUrl, alt: image.altText })),
  }
}

export async function saveHero(db: Db, input: HeroInput): Promise<void> {
  const { images, ...fields } = input
  const set = { ...fields, updatedAt: nowIso() }
  await db.batch(
    rawBatch([
      db.insert(storefrontHomepage).values({ id: 1, ...set }).onConflictDoUpdate({ target: storefrontHomepage.id, set }),
      db.delete(storefrontHeroImages),
      ...images.map((image, position) => db.insert(storefrontHeroImages).values({ id: crypto.randomUUID(), position, imageUrl: image.url, altText: image.alt })),
    ]),
  )
}

/* ---------------------------------------------------------------- nav items */

export interface NavCategoryRow {
  id: string
  name: string
  nameEn: string | null
  slug: string
  parentId: string | null
}

export async function readNav(db: Db): Promise<NavCategoryRow[]> {
  return db
    .select({ id: categories.id, name: categories.name, nameEn: categories.nameEn, slug: categories.slug, parentId: categories.parentId })
    .from(storefrontNavCategories)
    .innerJoin(categories, eq(categories.id, storefrontNavCategories.categoryId))
    .orderBy(asc(storefrontNavCategories.position))
}

/** Replaces the list. At most 5, no repeats, every id a real category (the table has a trigger for the same limit). */
export async function saveNav(db: Db, categoryIds: readonly string[]): Promise<NavCategoryRow[]> {
  if (categoryIds.length > NAV_CATEGORIES_MAX) throw new BadRequestError(`At most ${NAV_CATEGORIES_MAX} navigation items`, "NAV_CATEGORIES_MAX")
  if (new Set(categoryIds).size !== categoryIds.length) throw new BadRequestError("A category can be listed once", "NAV_CATEGORY_DUPLICATE")
  if (categoryIds.length > 0) {
    const found = await db.select({ id: categories.id }).from(categories).where(inArray(categories.id, [...categoryIds]))
    if (found.length !== categoryIds.length) throw new BadRequestError("Unknown category", "NAV_CATEGORY_UNKNOWN")
  }
  await db.batch(rawBatch([db.delete(storefrontNavCategories), ...categoryIds.map((categoryId, position) => db.insert(storefrontNavCategories).values({ categoryId, position }))]))
  return readNav(db)
}

/* ------------------------------------------------------------- store info */

const phone = z.string().trim().max(40)
export const infoSchema = z.object({
  hotline: phone,
  whatsapp: phone,
  email: z.union([z.literal(""), z.string().trim().email().max(200)]),
  address: z.string().trim().max(400),
  about: z.string().trim().max(2000),
  mission: z.string().trim().max(1000),
  vision: z.string().trim().max(1000),
  social: z.array(z.object({ platform: z.enum(socialPlatforms), url: z.string().trim().max(300) })).max(socialPlatforms.length),
})
export type InfoInput = z.infer<typeof infoSchema>

export async function readInfo(db: Db): Promise<InfoInput> {
  const [row, links] = await Promise.all([db.select().from(storeProfile).where(eq(storeProfile.id, 1)).get(), db.select().from(storeSocialLinks)])
  const byPlatform = new Map(links.map((l) => [l.platform, l.url]))
  return {
    hotline: row?.hotline ?? "",
    whatsapp: row?.whatsapp ?? "",
    email: row?.email ?? "",
    address: row?.address ?? "",
    about: row?.about ?? "",
    mission: row?.mission ?? "",
    vision: row?.vision ?? "",
    social: socialPlatforms.map((platform) => ({ platform, url: byPlatform.get(platform) ?? "" })),
  }
}

export async function saveInfo(db: Db, input: InfoInput): Promise<void> {
  const seen = new Set<string>()
  for (const item of input.social) {
    if (seen.has(item.platform)) throw new BadRequestError("A platform can be listed once", "SOCIAL_DUPLICATE")
    seen.add(item.platform)
    if (item.url !== "" && !/^https:\/\//.test(item.url)) throw new BadRequestError("Social links start with https://", "SOCIAL_URL_INVALID", { platform: item.platform })
  }
  const { social, ...fields } = input
  const set = { ...fields, updatedAt: nowIso() }
  await db.batch(
    rawBatch([
      db.insert(storeProfile).values({ id: 1, ...set }).onConflictDoUpdate({ target: storeProfile.id, set }),
      db.delete(storeSocialLinks),
      ...social.filter((item) => item.url !== "").map((item) => db.insert(storeSocialLinks).values({ platform: item.platform, url: item.url })),
    ]),
  )
}

/* --------------------------------------------------------------------- SEO */

export const seoSchema = z.object({
  siteTitle: z.string().trim().max(70),
  metaDescription: z.string().trim().max(200),
  ogImageUrl: z.string().trim().max(500),
  keywords: z.string().trim().max(300),
})
export type SeoInput = z.infer<typeof seoSchema>

const normalizeKeywords = (value: string) =>
  [...new Set(value.split(",").map((word) => word.trim()).filter(Boolean))].join(", ")

export async function readSeo(db: Db): Promise<SeoInput> {
  const row = await db.select().from(storeSeo).where(eq(storeSeo.id, 1)).get()
  return { siteTitle: row?.siteTitle ?? "", metaDescription: row?.metaDescription ?? "", ogImageUrl: row?.ogImageUrl ?? "", keywords: row?.keywords ?? "" }
}

export async function saveSeo(db: Db, input: SeoInput): Promise<void> {
  const set = { ...input, keywords: normalizeKeywords(input.keywords), updatedAt: nowIso() }
  await db.insert(storeSeo).values({ id: 1, ...set }).onConflictDoUpdate({ target: storeSeo.id, set })
}

/* ------------------------------------------------------------- collections */

export const collectionTypes = ["featured", "seasonal", "manual"] as const
export type CollectionType = (typeof collectionTypes)[number]

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const collectionInput = z.object({
  titleBn: z.string().trim().min(1).max(80),
  titleEn: z.string().trim().max(80).nullable().optional(),
  slug: z.string().trim().min(1).max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).optional(),
  shuffle: z.boolean().default(false),
  showOnHome: z.boolean().default(false),
  status: z.enum(["draft", "active"]).default("active"),
  startsOn: date.nullable().optional(),
  endsOn: date.nullable().optional(),
})
export type CollectionInput = z.infer<typeof collectionInput>

/** Seasonal when it has dates, featured when it is on the home page, otherwise a plain manual collection. */
export function collectionTypeOf(row: { startsOn: string | null; endsOn: string | null; showOnHome: boolean }): CollectionType {
  if (row.startsOn || row.endsOn) return "seasonal"
  return row.showOnHome ? "featured" : "manual"
}

/** Visible today (Dhaka): active and inside its inclusive window. */
export function isCollectionVisible(row: { status: string; startsOn: string | null; endsOn: string | null }, today: string): boolean {
  return row.status === "active" && (!row.startsOn || row.startsOn <= today) && (!row.endsOn || row.endsOn >= today)
}

export interface AdminCollection {
  id: string
  slug: string
  titleBn: string
  titleEn: string | null
  type: CollectionType
  shuffle: boolean
  showOnHome: boolean
  status: "draft" | "active"
  startsOn: string | null
  endsOn: string | null
  sortOrder: number
  productCount: number
  visibleNow: boolean
}

const productCountSql = sql<number>`(select count(*) from collection_products cp where cp.collection_id = collections.id)`.mapWith(Number)

export async function listCollections(db: Db): Promise<AdminCollection[]> {
  const today = dhakaDate()
  const rows = await db
    .select({ row: collections, productCount: productCountSql })
    .from(collections)
    .orderBy(asc(collections.sortOrder), asc(collections.titleBn), asc(collections.id))
  return rows.map(({ row, productCount }) => ({
    id: row.id,
    slug: row.slug,
    titleBn: row.titleBn,
    titleEn: row.titleEn,
    type: collectionTypeOf(row),
    shuffle: row.defaultSort === "shuffle",
    showOnHome: row.showOnHome,
    status: row.status,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    sortOrder: row.sortOrder,
    productCount,
    visibleNow: isCollectionVisible(row, today),
  }))
}

async function slugFor(db: Db, title: string, wanted: string | undefined, ownId?: string): Promise<string> {
  const base = (wanted ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")) || "collection"
  const trimmed = base.slice(0, 50)
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? trimmed : `${trimmed}-${attempt + 1}`
    const taken = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, candidate)).get()
    if (!taken || taken.id === ownId) return candidate
    if (wanted) throw new ConflictError("This address is already used by another collection", "COLLECTION_SLUG_TAKEN")
  }
  return `${trimmed}-${crypto.randomUUID().slice(0, 6)}`
}

function windowCheck(input: { startsOn?: string | null | undefined; endsOn?: string | null | undefined }) {
  if (input.startsOn && input.endsOn && input.endsOn < input.startsOn) throw new BadRequestError("The end date is before the start date", "COLLECTION_WINDOW_INVALID")
}

export async function createCollection(db: Db, input: CollectionInput): Promise<AdminCollection> {
  windowCheck(input)
  const id = crypto.randomUUID()
  const last = await db.select({ max: sql<number>`coalesce(max(${collections.sortOrder}), -1)`.mapWith(Number) }).from(collections).get()
  await db.insert(collections).values({
    id,
    slug: await slugFor(db, input.titleEn || input.titleBn, input.slug),
    titleBn: input.titleBn,
    titleEn: input.titleEn || null,
    kind: "manual",
    defaultSort: input.shuffle ? "shuffle" : "manual",
    showOnHome: input.showOnHome,
    status: input.status,
    startsOn: input.startsOn ?? null,
    endsOn: input.endsOn ?? null,
    sortOrder: (last?.max ?? -1) + 1,
  })
  return readCollection(db, id)
}

export async function readCollection(db: Db, id: string): Promise<AdminCollection> {
  const found = (await listCollections(db)).find((item) => item.id === id)
  if (!found) throw new NotFoundError("Collection not found")
  return found
}

export async function updateCollection(db: Db, id: string, input: Partial<CollectionInput>): Promise<AdminCollection> {
  const current = await db.select().from(collections).where(eq(collections.id, id)).get()
  if (!current) throw new NotFoundError("Collection not found")
  windowCheck({ startsOn: input.startsOn !== undefined ? input.startsOn : current.startsOn, endsOn: input.endsOn !== undefined ? input.endsOn : current.endsOn })
  await db
    .update(collections)
    .set({
      titleBn: input.titleBn,
      titleEn: input.titleEn === undefined ? undefined : input.titleEn || null,
      slug: input.slug ? await slugFor(db, input.slug, input.slug, id) : undefined,
      defaultSort: input.shuffle === undefined ? undefined : input.shuffle ? "shuffle" : "manual",
      showOnHome: input.showOnHome,
      status: input.status,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      updatedAt: nowIso(),
    })
    .where(eq(collections.id, id))
  return readCollection(db, id)
}

export async function deleteCollection(db: Db, id: string): Promise<void> {
  const used = await db.all(sql`select 1 from menu_items where collection_id = ${id} limit 1`)
  if (used.length > 0) throw new ConflictError("This collection is used by a menu item", "COLLECTION_IN_USE")
  const removed = await db.delete(collections).where(eq(collections.id, id)).returning({ id: collections.id })
  if (removed.length === 0) throw new NotFoundError("Collection not found")
}

/** Sets `sort_order` to the position in `ids`. The list must hold every collection exactly once. */
export async function reorderCollections(db: Db, ids: readonly string[]): Promise<void> {
  const all = await db.select({ id: collections.id }).from(collections)
  if (all.length !== ids.length || new Set(ids).size !== ids.length || all.some((row) => !ids.includes(row.id))) {
    throw new ConflictError("The collection list changed, reload and try again", "COLLECTIONS_STALE")
  }
  if (ids.length === 0) return
  await db.batch(rawBatch(ids.map((id, position) => db.update(collections).set({ sortOrder: position }).where(eq(collections.id, id)))))
}

export interface CollectionProductRow {
  id: string
  name: string
  imageUrl: string | null
  categoryName: string
}

export async function listCollectionProducts(db: Db, collectionId: string): Promise<CollectionProductRow[]> {
  const exists = await db.select({ id: collections.id }).from(collections).where(eq(collections.id, collectionId)).get()
  if (!exists) throw new NotFoundError("Collection not found")
  return db
    .select({
      id: products.id,
      name: products.name,
      categoryName: categories.name,
      imageUrl: sql<string | null>`(select url from product_images pi where pi.product_id = products.id order by pi.is_primary desc, pi.sort_order limit 1)`,
    })
    .from(collectionProducts)
    .innerJoin(products, eq(products.id, collectionProducts.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(collectionProducts.collectionId, collectionId))
    .orderBy(asc(collectionProducts.position), asc(collectionProducts.productId))
}

export const COLLECTION_PRODUCTS_MAX = 200

/** Replaces the ordered product list of a collection (attach, detach and order in one save). */
export async function setCollectionProducts(db: Db, collectionId: string, productIds: readonly string[]): Promise<CollectionProductRow[]> {
  if (productIds.length > COLLECTION_PRODUCTS_MAX) throw new BadRequestError(`At most ${COLLECTION_PRODUCTS_MAX} products`, "COLLECTION_TOO_MANY_PRODUCTS")
  if (new Set(productIds).size !== productIds.length) throw new BadRequestError("A product can be listed once", "COLLECTION_PRODUCT_DUPLICATE")
  const exists = await db.select({ id: collections.id }).from(collections).where(eq(collections.id, collectionId)).get()
  if (!exists) throw new NotFoundError("Collection not found")
  for (let start = 0; start < productIds.length; start += 90) {
    const chunk = productIds.slice(start, start + 90)
    const found = await db.select({ id: products.id }).from(products).where(inArray(products.id, chunk))
    if (found.length !== chunk.length) throw new BadRequestError("Unknown product", "COLLECTION_PRODUCT_UNKNOWN")
  }
  await db.batch(
    rawBatch([
      db.delete(collectionProducts).where(eq(collectionProducts.collectionId, collectionId)),
      ...productIds.map((productId, position) => db.insert(collectionProducts).values({ collectionId, productId, position })),
      db.update(collections).set({ updatedAt: nowIso() }).where(eq(collections.id, collectionId)),
    ]),
  )
  return listCollectionProducts(db, collectionId)
}

/** FNV-1a 32 bit, the stable daily shuffle key. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

/** The collection's product ids as the storefront shows them: manual order, or a shuffle that is stable for the Dhaka day. */
export function orderForStorefront(ids: readonly string[], shuffle: boolean, collectionId: string, today: string): string[] {
  if (!shuffle) return [...ids]
  return [...ids].sort((a, b) => fnv1a(`${today}:${collectionId}:${a}`) - fnv1a(`${today}:${collectionId}:${b}`) || a.localeCompare(b))
}

/* ------------------------------------------------------------------- stats */

export interface StorefrontStats {
  days: number
  orders: { total: number; previous: number; series: { date: string; value: number }[] }
  revenue: { total: number; previous: number; series: { date: string; value: number }[] }
  averageOrder: { value: number; previous: number; series: { date: string; value: number }[] }
  catalog: { published: number; hidden: number }
  stock: { inStock: number; low: number; out: number }
  topProducts: { name: string; units: number }[]
}

const DAY_MS = 86_400_000

/** Storefront channel, orders that still count (not cancelled or refunded), the last `days` Dhaka days against the days before. */
export async function readStorefrontStats(db: Db, days = 30, at: Date = new Date()): Promise<StorefrontStats> {
  const keys = Array.from({ length: days }, (_, i) => dhakaDate(new Date(at.getTime() - (days - 1 - i) * DAY_MS)))
  const previousStart = dhakaDate(new Date(at.getTime() - (2 * days - 1) * DAY_MS))
  const day = sql.raw(dhakaDayOf("placed_at"))
  const live = sql`channel = 'storefront' and order_status not in ('cancelled', 'refunded')`

  const [dayRows, publishedRow, hiddenRow, levels, top] = await Promise.all([
    db.all<{ date: string; orders: number; revenue: number }>(
      sql`select ${day} as date, count(*) as orders, coalesce(sum(${orderTotalSql}), 0) as revenue from orders where ${live} and ${day} >= ${previousStart} and ${day} <= ${keys[days - 1]} group by ${day}`,
    ),
    db.get<{ n: number }>(sql`select count(*) as n from storefront_products sp join products p on p.id = sp.product_id where sp.status = 'published' and p.status = 'active'`),
    db.get<{ n: number }>(sql`select count(*) as n from products p where p.status = 'active' and not exists (select 1 from storefront_products sp where sp.product_id = p.id and sp.status = 'published')`),
    db.all<{ level: "in" | "low" | "out"; n: number }>(
      sql`select level, count(*) as n from (select ${productLevelSql} as level from products join storefront_products sp on sp.product_id = products.id where sp.status = 'published' and products.status = 'active') group by level`,
    ),
    db.all<{ name: string; units: number }>(
      sql`select p.name as name, sum(oi.quantity) as units from order_items oi join orders on orders.id = oi.order_id join variants v on v.id = oi.variant_id join products p on p.id = v.product_id where ${live} and ${day} >= ${keys[0]} group by p.id order by units desc, p.name limit 5`,
    ),
  ])

  const byDay = new Map(dayRows.map((row) => [row.date, { orders: Number(row.orders), revenue: Number(row.revenue) }]))
  const current = new Set(keys)
  let previousOrders = 0
  let previousRevenue = 0
  for (const [date, value] of byDay) {
    if (!current.has(date)) {
      previousOrders += value.orders
      previousRevenue += value.revenue
    }
  }
  const ordersSeries = keys.map((date) => ({ date, value: byDay.get(date)?.orders ?? 0 }))
  const revenueSeries = keys.map((date) => ({ date, value: fromPaisa(byDay.get(date)?.revenue ?? 0) }))
  const totalOrders = ordersSeries.reduce((sum, p) => sum + p.value, 0)
  const totalRevenuePaisa = keys.reduce((sum, date) => sum + (byDay.get(date)?.revenue ?? 0), 0)
  const level = new Map(levels.map((row) => [row.level, Number(row.n)]))
  return {
    days,
    orders: { total: totalOrders, previous: previousOrders, series: ordersSeries },
    revenue: { total: fromPaisa(totalRevenuePaisa), previous: fromPaisa(previousRevenue), series: revenueSeries },
    averageOrder: {
      value: totalOrders > 0 ? Math.round(fromPaisa(totalRevenuePaisa) / totalOrders) : 0,
      previous: previousOrders > 0 ? Math.round(fromPaisa(previousRevenue) / previousOrders) : 0,
      series: keys.map((date) => {
        const value = byDay.get(date)
        return { date, value: value && value.orders > 0 ? Math.round(fromPaisa(value.revenue) / value.orders) : 0 }
      }),
    },
    catalog: { published: Number(publishedRow?.n ?? 0), hidden: Number(hiddenRow?.n ?? 0) },
    stock: { inStock: level.get("in") ?? 0, low: level.get("low") ?? 0, out: level.get("out") ?? 0 },
    topProducts: top.map((row) => ({ name: row.name, units: Number(row.units) })),
  }
}

/* ------------------------------------------------------------ public config */

export async function readPublicHomeConfig(db: Db, today = dhakaDate()) {
  const [hero, nav, info, seo, rows] = await Promise.all([
    readHero(db),
    readNav(db),
    readInfo(db),
    readSeo(db),
    db
      .select()
      .from(collections)
      .where(and(eq(collections.showOnHome, true), eq(collections.status, "active")))
      .orderBy(asc(collections.sortOrder), asc(collections.id)),
  ])
  const visible = rows.filter((row) => isCollectionVisible(row, today))
  const members = visible.length
    ? await db
        // The storefront knows a product by its storefront_products id, and only published ones are shown.
        .select({ collectionId: collectionProducts.collectionId, productId: storefrontProducts.id })
        .from(collectionProducts)
        .innerJoin(storefrontProducts, eq(storefrontProducts.productId, collectionProducts.productId))
        .where(and(inArray(collectionProducts.collectionId, visible.map((row) => row.id)), eq(storefrontProducts.status, "published")))
        .orderBy(asc(collectionProducts.position), asc(collectionProducts.productId))
    : []
  return {
    hero,
    nav,
    info,
    seo,
    collections: visible.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: { bn: row.titleBn, en: row.titleEn },
      type: collectionTypeOf(row),
      productIds: orderForStorefront(
        members.filter((m) => m.collectionId === row.id).map((m) => m.productId),
        row.defaultSort === "shuffle",
        row.id,
        today,
      ),
    })),
  }
}

