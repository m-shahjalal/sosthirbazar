import type { D1Database } from "@cloudflare/workers-types"
import type { SQL } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core"

const dialect = new SQLiteAsyncDialect()

/**
 * A raw SQL statement that can sit in `db.batch([...])` next to Drizzle builders. Drizzle's own `db.run()` cannot
 * be batched when it has bound parameters, and the statements that read a JSON array through `json_each(?)`
 * (one parameter however many rows, so no 100 parameter limit) always have one.
 */
export function rawBatchItem(d1: D1Database, query: SQL): BatchItem<"sqlite"> {
  const built = dialect.sqlToQuery(query)
  const item = {
    _prepare: () => ({
      stmt: d1.prepare(built.sql),
      getQuery: () => ({ ...built, method: "run" as const }),
      mapResult: (result: unknown) => result,
    }),
  }
  return item as unknown as BatchItem<"sqlite">
}

/** D1 batches need a non-empty tuple; callers build the statements as a plain array. */
export const rawBatch = (items: BatchItem<"sqlite">[]) => items as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]
