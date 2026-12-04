import { type SQL, sql } from "drizzle-orm"

import { discounts } from "../../../database/schema"

export function searchDiscounts(q: string | undefined): SQL | undefined {
  const needle = q?.trim().toLowerCase()
  if (!needle) return undefined
  return sql`(instr(lower(${discounts.name}), ${needle}) > 0 or instr(lower(coalesce(${discounts.code}, '')), ${needle}) > 0)`
}
