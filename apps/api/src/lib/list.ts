import { z } from "@hono/zod-openapi"
import { and, asc, desc, type SQL, sql } from "drizzle-orm"
import type { SQLiteColumn } from "drizzle-orm/sqlite-core"

import { phonePrefix } from "./phone"

/**
 * Server-side lists: one URL format for every list endpoint, matching
 * `@bagdad/contracts/list-query` in the web app.
 *
 *   ?page=2&pageSize=20&sort=price.desc,name.asc&q=tomato&status=active,draft
 */

export const pageSizes = [10, 20, 50, 100] as const

export const listParams = {
  page: z.coerce.number().int().min(1).default(1).openapi({ example: 1 }),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => (pageSizes as readonly number[]).includes(value), "Page size must be 10, 20, 50 or 100")
    .default(20)
    .openapi({ example: 20 }),
  sort: z
    .string()
    .regex(/^\w+\.(asc|desc)(,\w+\.(asc|desc)){0,2}$/, "Use column.asc or column.desc, up to 3, comma separated")
    .optional()
    .openapi({ example: "price.desc" }),
  q: z.string().trim().max(100).optional().openapi({ description: "Free text search" }),
}

/** A facet filter: comma separated values, any of which matches. */
export const facetParam = (description: string) => z.string().max(500).optional().openapi({ description })

export function csv(value: string | undefined): string[] {
  return value ? value.split(",").map((part) => part.trim()).filter(Boolean) : []
}

type Sortable = SQLiteColumn | SQL

/** ORDER BY from `sort`, using only the allowed columns; unknown ids are ignored. */
export function orderFrom(sort: string | undefined, allowed: Record<string, Sortable>, fallback: SQL[]): SQL[] {
  const order = csv(sort).flatMap((part) => {
    const [id, direction] = part.split(".")
    const column = id ? allowed[id] : undefined
    if (!column) return []
    return [direction === "desc" ? desc(column) : asc(column)]
  })
  return order.length > 0 ? order : fallback
}

/**
 * Bangla য়, ড় and ঢ় exist as one code point (U+09DF, U+09DC, U+09DD) and as letter + nukta (U+09BC). Keyboards,
 * paste and stored data disagree on which, and SQLite compares bytes, so a search tries both spellings.
 */
const NUKTA_PAIRS: [string, string][] = [
  ["\u09AF\u09BC", "\u09DF"],
  ["\u09A1\u09BC", "\u09DC"],
  ["\u09A2\u09BC", "\u09DD"],
]

/** The distinct spellings of a search word: as typed, with nukta letters decomposed, and precomposed. */
export function spellings(word: string): string[] {
  let decomposed = word
  let composed = word
  for (const [pair, single] of NUKTA_PAIRS) {
    decomposed = decomposed.split(single).join(pair)
    composed = composed.split(pair).join(single)
  }
  return [...new Set([word, decomposed, composed])]
}

/** Case-insensitive "contains" over several columns. instr() needs no LIKE escaping. */
export function search(q: string | undefined, columns: Sortable[]): SQL | undefined {
  const needle = q?.trim().toLowerCase()
  if (!needle) return undefined
  const parts = spellings(needle).flatMap((form) =>
    columns.map((column) => sql`instr(lower(coalesce(${column}, '')), ${form}) > 0`),
  )
  return sql`(${sql.join(parts, sql` or `)})`
}

/**
 * Product search through the FTS5 index (name, SKU, category name): every word is a prefix match.
 * Words are reduced to letters, marks and digits and quoted, so user input can never be FTS syntax.
 */
export function searchProducts(q: string | undefined, idColumn: Sortable): SQL | undefined {
  const words = q?.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  if (words.length === 0) return undefined
  const match = words
    .map((word) => {
      const forms = spellings(word).map((form) => `"${form}"*`)
      return forms.length === 1 ? forms[0] : `(${forms.join(" OR ")})`
    })
    .join(" ")
  return sql`${idColumn} in (select product_id from products_fts where products_fts match ${match})`
}

/**
 * Order search: order number prefix, normalized phone prefix, or customer name contains.
 * The term is always bound as a parameter; LIKE wildcards in it are escaped.
 */
export function searchOrders(
  q: string | undefined,
  columns: { orderNumber: Sortable; phone: Sortable; name: Sortable },
): SQL | undefined {
  const term = q?.trim()
  if (!term) return undefined
  const escaped = term.replace(/[\\%_]/g, (ch) => `\\${ch}`)
  const parts: SQL[] = [
    sql`${columns.orderNumber} like ${`${escaped}%`} escape '\\'`,
    sql`instr(lower(${columns.name}), ${term.toLowerCase()}) > 0`,
  ]
  const phone = phonePrefix(term)
  if (phone) parts.push(sql`${columns.phone} like ${`${phone.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`} escape '\\'`)
  return sql`(${sql.join(parts, sql` or `)})`
}

/** `column IN (values)` for a facet, or nothing when no value is chosen. */
export function anyOf(expression: Sortable, values: string[]): SQL | undefined {
  if (values.length === 0) return undefined
  return sql`${expression} in (${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )})`
}

/**
 * Conditions keyed by name, so a facet's own counts can leave out its own filter:
 * picking "draft" still shows how many rows "active" would add.
 */
export function whereExcept(conditions: Record<string, SQL | undefined>, skip?: string): SQL | undefined {
  return and(...Object.entries(conditions).flatMap(([key, condition]) => (key === skip || !condition ? [] : [condition])))
}


export function toCounts(rows: { value: string | null; count: number }[]): Record<string, number> {
  return Object.fromEntries(rows.map((row) => [row.value ?? "", row.count]))
}

export function offsetOf(page: number, pageSize: number) {
  return (page - 1) * pageSize
}

export const facetCountsSchema = z.record(z.string(), z.record(z.string(), z.number()))
