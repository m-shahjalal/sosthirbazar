import { asc, eq, inArray } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { rawBatch } from "../../../database/raw-batch"
import { categories, storefrontNavCategories } from "../../../database/schema"
import { BadRequestError } from "../../../lib/app-errors"

export const NAV_CATEGORIES_MAX = 5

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
