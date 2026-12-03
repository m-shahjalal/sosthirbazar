import { sql } from "drizzle-orm"
import { check, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { oneOf } from "./shared"

/** A pack is not convertible to pieces or weight, so it is its own dimension with its own base. */
export const unitDimensions = ["weight", "volume", "count", "pack"] as const
export const unitStatuses = ["active", "inactive"] as const
export type UnitDimension = (typeof unitDimensions)[number]
export type UnitStatus = (typeof unitStatuses)[number]

/**
 * Units of measure. `factor` is the size in the dimension's base unit (g = 1, kg = 1000, ml = 1,
 * litre = 1000, piece = 1, dozen = 12), so a variant's base quantity is unit_quantity * factor.
 */
export const units = sqliteTable(
  "units",
  {
    id: text("id").primaryKey(),
    dimension: text("dimension", { enum: unitDimensions }).notNull(),
    code: text("code").notNull().unique(),
    nameBn: text("name_bn").notNull(),
    nameEn: text("name_en").notNull(),
    symbolBn: text("symbol_bn").notNull(),
    symbolEn: text("symbol_en").notNull(),
    factor: integer("factor").notNull(),
    status: text("status", { enum: unitStatuses }).notNull().default("active"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    // Exactly one base unit (factor 1) per dimension.
    uniqueIndex("uq_units_base").on(table.dimension).where(sql`${table.factor} = 1`),
    check("units_dimension_check", oneOf(table.dimension, unitDimensions)),
    check("units_factor_check", sql`${table.factor} > 0`),
    check("units_status_check", oneOf(table.status, unitStatuses)),
    check("units_code_check", sql`length(${table.code}) > 0 AND ${table.code} = lower(${table.code}) AND ${table.code} NOT GLOB '*[ /?#]*'`),
  ],
)

export type Unit = typeof units.$inferSelect
