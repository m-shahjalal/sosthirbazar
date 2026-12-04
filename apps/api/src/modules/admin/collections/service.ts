import { asc, eq, inArray, sql } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import type { Db } from "../../../database/client"
import { rawBatch } from "../../../database/raw-batch"
import { categories, collectionProducts, collections, products } from "../../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../../lib/app-errors"
import { dhakaDate, nowIso } from "../../../lib/time"

export const collectionTypes = ["featured", "seasonal", "manual"] as const

export type CollectionType = (typeof collectionTypes)[number]

export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const collectionInput = z.object({
  titleBn: z.string().trim().min(1).max(80),
  titleEn: z.string().trim().max(80).nullable().optional(),
  descriptionBn: z.string().trim().max(600).nullable().optional(),
  descriptionEn: z.string().trim().max(600).nullable().optional(),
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
  descriptionBn: string | null
  descriptionEn: string | null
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
    descriptionBn: row.descriptionBn,
    descriptionEn: row.descriptionEn,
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
    descriptionBn: input.descriptionBn || null,
    descriptionEn: input.descriptionEn || null,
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
      descriptionBn: input.descriptionBn === undefined ? undefined : input.descriptionBn || null,
      descriptionEn: input.descriptionEn === undefined ? undefined : input.descriptionEn || null,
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
