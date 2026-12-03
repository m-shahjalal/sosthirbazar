import { sql } from "drizzle-orm"
import { type AnySQLiteColumn, check, text } from "drizzle-orm/sqlite-core"

/**
 * Drizzle schema for the D1 database, one file per table or domain (index.ts re-exports all of it).
 * Wrangler applies the SQL in `migrations`; drizzle-kit only generates it from these files.
 *
 * Conventions:
 * - Money is INTEGER paisa (1 taka = 100 paisa). The HTTP API speaks taka; see lib/money.ts.
 *   A discount `value` is paisa for the "fixed" type and a percent (0 < v <= 100) for "percentage".
 * - Timestamps are ISO 8601 UTC with milliseconds and a Z, e.g. 2026-12-03T10:15:30.123Z.
 *   Discount starts_at / ends_at are Dhaka calendar dates (YYYY-MM-DD), not instants.
 * - The store sells in one currency (BDT); there is no currency column.
 * - See README.md in this folder for the normal-form analysis of every table.
 */

export const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
export const createdAt = () => text("created_at").notNull().default(now)
export const updatedAt = () => text("updated_at").notNull().default(now)

/** CHECK (column IN (...)) as the original SQL wrote it. */
export function oneOf(column: AnySQLiteColumn, values: readonly string[]) {
  return sql`${column} IN (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`
}

/** Lowercase, no whitespace and none of / ? #. Bangla letters have no case, so they pass. */
export function slugRule(column: AnySQLiteColumn, name: string) {
  return check(name, sql`length(${column}) > 0 AND ${column} = lower(${column}) AND ${column} NOT GLOB '*[ /?#]*'`)
}
