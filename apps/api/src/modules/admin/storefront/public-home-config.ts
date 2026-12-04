import { and, asc, eq, inArray } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { collectionProducts, collections, storefrontProducts } from "../../../database/schema"
import { dhakaDate } from "../../../lib/time"
import { collectionTypeOf, isCollectionVisible } from "../collections/service"
import { readHero } from "./hero"
import { readSections } from "./home-sections"
import { readNav } from "./nav"
import { readInfo, readSeo } from "./store-info"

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

export async function readPublicHomeConfig(db: Db, today = dhakaDate()) {
  const [hero, nav, info, seo, sections, rows] = await Promise.all([
    readHero(db),
    readNav(db),
    readInfo(db),
    readSeo(db),
    readSections(db),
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
    sections,
    collections: visible.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: { bn: row.titleBn, en: row.titleEn },
      description: { bn: row.descriptionBn, en: row.descriptionEn },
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
