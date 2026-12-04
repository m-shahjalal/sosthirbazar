import { and, count, eq, ne, sql } from "drizzle-orm"

import type { Db } from "../../../database/client"
import { unitDimensions, units, variants } from "../../../database/schema"

export const unitUses = sql<number>`(select count(*) from variants where variants.unit_id = units.id)`

export async function unitUsage(db: Db, id: string): Promise<number> {
  const row = await db.select({ n: count() }).from(variants).where(eq(variants.unitId, id)).get()
  return row?.n ?? 0
}

/** A dimension has at most one base unit (factor 1); the index enforces it, this gives the message. */
export async function baseTaken(db: Db, dimension: string, exceptId?: string) {
  const row = await db
    .select({ id: units.id })
    .from(units)
    .where(and(eq(units.dimension, dimension as (typeof unitDimensions)[number]), eq(units.factor, 1), exceptId ? ne(units.id, exceptId) : undefined))
    .get()
  return Boolean(row)
}

// ─── Options and attributes (same shape: a library entry with ordered values) ────────────────

export const unitColumns = {
  id: units.id,
  dimension: units.dimension,
  code: units.code,
  nameBn: units.nameBn,
  nameEn: units.nameEn,
  symbolBn: units.symbolBn,
  symbolEn: units.symbolEn,
  factor: units.factor,
  status: units.status,
  sortOrder: units.sortOrder,
}
