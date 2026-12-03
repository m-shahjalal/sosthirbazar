import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import type { D1Database } from "@cloudflare/workers-types"

import { createDb } from "../database/client"

/**
 * A D1 look-alike on `node:sqlite`, so the real library code (Drizzle queries, batches, triggers) runs against a real
 * SQLite built from every migration in order. Only what Drizzle's D1 driver and `rawBatchItem` use is implemented:
 * prepare, bind, run, all, raw, first and batch (one transaction, rolled back on the first error, like D1).
 */

interface Statement {
  run: (...values: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint }
  all: (...values: unknown[]) => Record<string, unknown>[]
  setReturnArrays: (enabled: boolean) => void
}
export interface SqliteDatabase {
  exec: (sql: string) => void
  prepare: (sql: string) => Statement
}

const sqliteModule = "node:sqlite"
const { DatabaseSync } = (await import(/* @vite-ignore */ sqliteModule)) as unknown as { DatabaseSync: new (path: string) => SqliteDatabase }

const migrationsDir = join(import.meta.dirname, "../../migrations")

/** An in-memory database with every migration applied and foreign keys on. */
export function freshSqlite(): SqliteDatabase {
  const sqlite = new DatabaseSync(":memory:")
  sqlite.exec("PRAGMA foreign_keys = ON")
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) sqlite.exec(readFileSync(join(migrationsDir, file), "utf8"))
  return sqlite
}

const toParams = (values: unknown[]) => values.map((value) => (typeof value === "boolean" ? Number(value) : value === undefined ? null : value))

function createStatement(sqlite: SqliteDatabase, sql: string, params: unknown[] = []) {
  const run = () => {
    const statement = sqlite.prepare(sql)
    if (/^\s*(select|with|pragma)\b/i.test(sql) || /\breturning\b/i.test(sql)) {
      const results = statement.all(...toParams(params))
      return { results, success: true, meta: { changes: 0 } }
    }
    const info = statement.run(...toParams(params))
    return { results: [] as Record<string, unknown>[], success: true, meta: { changes: Number(info.changes) } }
  }
  const self = {
    bind: (...values: unknown[]) => createStatement(sqlite, sql, values),
    run: async () => run(),
    all: async () => run(),
    first: async () => run().results[0] ?? null,
    raw: async () => {
      const statement = sqlite.prepare(sql)
      statement.setReturnArrays(true)
      return statement.all(...toParams(params)) as unknown as unknown[][]
    },
    /** Used by `batch`. */
    execute: run,
  }
  return self
}

export function createD1(sqlite: SqliteDatabase): D1Database {
  const d1 = {
    prepare: (sql: string) => createStatement(sqlite, sql),
    batch: async (statements: ReturnType<typeof createStatement>[]) => {
      sqlite.exec("BEGIN")
      try {
        const results = statements.map((statement) => statement.execute())
        sqlite.exec("COMMIT")
        return results
      } catch (error) {
        sqlite.exec("ROLLBACK")
        throw error
      }
    },
    exec: async (sql: string) => sqlite.exec(sql),
  }
  return d1 as unknown as D1Database
}

/** A migrated database with its D1 shim and a Drizzle client, the way a request handler sees them. */
export function createTestEnv() {
  const sqlite = freshSqlite()
  const d1 = createD1(sqlite)
  return { sqlite, d1, db: createDb(d1) }
}
