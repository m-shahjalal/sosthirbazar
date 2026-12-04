import type { SQLiteColumn } from "drizzle-orm/sqlite-core"
import { sql } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import { options, optionValues } from "../../../database/schema"

const valueSchema = z.object({
  id: z.string(),
  labelBn: z.string(),
  labelEn: z.string(),
  sortOrder: z.number(),
  usedBy: z.number(),
})

export const libraryRowSchema = z.object({
  id: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  sortOrder: z.number(),
  isFilter: z.boolean().optional(),
  usedBy: z.number(),
  values: z.array(valueSchema),
})

export const valueBody = z.object({ labelBn: z.string().trim().min(1).max(60), labelEn: z.string().trim().min(1).max(60) })

export const nameBody = z.object({ nameBn: z.string().trim().min(1).max(60), nameEn: z.string().trim().min(1).max(60) })

export type LibraryConfig = {
  /** URL segment under /admin/settings and the noun in messages. */
  path: "options" | "attributes"
  noun: string
  table: typeof options
  valueTable: typeof optionValues
  /** The value table's column that points at the library entry. */
  ownerColumn: SQLiteColumn
  ownerKey: "optionId" | "attributeId"
  /** SQL counting the products (or variants) that use a library entry, and a value. */
  entryUses: ReturnType<typeof sql<number>>
  valueUses: ReturnType<typeof sql<number>>
  isFilter: boolean
}
