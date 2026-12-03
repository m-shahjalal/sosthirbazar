import { and, eq, isNull, sql } from "drizzle-orm"

import type { Db } from "../database/client"
import { idempotencyKeys } from "../database/schema"
import { ConflictError } from "./app-errors"

/** A key may be reused after this long; older rows are ignored on read and purged by the scheduled handler. */
export const KEY_TTL_MS = 24 * 60 * 60 * 1000
/** A claim without an order that is older than this belongs to a request that died, and may be taken over. */
const ABANDONED_AFTER_MS = 30_000

export const idempotencyKeyPattern = /^[A-Za-z0-9_-]{16,64}$/

export type Claim =
  | { state: "claimed" }
  | { state: "replay"; orderId: string }
  | { state: "mismatch" }
  | { state: "in_progress" }

/** SHA-256 (hex) of a JSON value with sorted keys, so the same request always hashes the same. */
export async function hashRequest(value: unknown): Promise<string> {
  const canonical = JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1))) : item,
  )
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

/**
 * Claims the key for this request. The first request with a key wins the claim (one insert, so exactly one of any
 * number of parallel requests does); the others find the claim and, once the winner has set the order id, replay it.
 * Expired rows and claims abandoned by a dead request are removed first.
 */
export async function claimKey(db: Db, key: string, requestHash: string, nowMs: number = Date.now()): Promise<Claim> {
  await db.delete(idempotencyKeys).where(and(eq(idempotencyKeys.key, key), sql`${idempotencyKeys.createdAt} < ${new Date(nowMs - KEY_TTL_MS).toISOString()}`))
  await db
    .delete(idempotencyKeys)
    .where(and(eq(idempotencyKeys.key, key), isNull(idempotencyKeys.orderId), sql`${idempotencyKeys.createdAt} < ${new Date(nowMs - ABANDONED_AFTER_MS).toISOString()}`))
  const inserted = await db.insert(idempotencyKeys).values({ key, requestHash, createdAt: new Date(nowMs).toISOString() }).onConflictDoNothing().returning({ key: idempotencyKeys.key }).get()
  if (inserted) return { state: "claimed" }
  const row = await db.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key)).get()
  if (!row) return claimKey(db, key, requestHash, nowMs)
  if (row.requestHash !== requestHash) return { state: "mismatch" }
  return row.orderId ? { state: "replay", orderId: row.orderId } : { state: "in_progress" }
}

/** Gives up a claim whose request failed before an order existed, so the same key can be retried. */
export function releaseClaim(db: Db, key: string) {
  return db.delete(idempotencyKeys).where(and(eq(idempotencyKeys.key, key), isNull(idempotencyKeys.orderId)))
}

/** Waits a moment for the request that holds the claim to finish, then returns what the key now says. */
export async function waitForOrder(db: Db, key: string, requestHash: string, attempts = 20, delayMs = 150): Promise<Claim | { state: "released" }> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    const row = await db.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key)).get()
    if (!row) return { state: "released" } // the first request failed and gave the key up: the caller claims it again
    if (row.requestHash !== requestHash) return { state: "mismatch" }
    if (row.orderId) return { state: "replay", orderId: row.orderId }
  }
  return { state: "in_progress" }
}

export const keyReused = () => new ConflictError("This idempotency key was already used with a different request.", "IDEMPOTENCY_KEY_REUSED")
export const inProgress = () => new ConflictError("This order is still being placed. Wait a moment and try again.", "IN_PROGRESS")

export function purgeKeys(db: Db, nowMs: number = Date.now()) {
  return db.delete(idempotencyKeys).where(sql`${idempotencyKeys.createdAt} < ${new Date(nowMs - KEY_TTL_MS).toISOString()}`)
}
