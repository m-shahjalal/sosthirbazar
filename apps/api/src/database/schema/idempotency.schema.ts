import { sql } from "drizzle-orm"
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { orders } from "./order.schema"
import { createdAt } from "./shared"

/**
 * One row per order placement attempt that carried an `Idempotency-Key`. The row is claimed first (order_id
 * null: the request is running) and gets the order id in the same batch that creates the order, so a repeat
 * of the same request finds the original order. It holds a reference, not a copy: the response of a replay
 * is derived from the order. Rows older than 24 hours are ignored on read and purged by the scheduled handler.
 */
export const idempotencyKeys = sqliteTable(
  "idempotency_keys",
  {
    key: text("key").primaryKey(),
    /** SHA-256 (hex) of the normalised request body, so the same key with a different body is detected. */
    requestHash: text("request_hash").notNull(),
    orderId: text("order_id").references(() => orders.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("idx_idempotency_keys_order").on(table.orderId),
    index("idx_idempotency_keys_created").on(table.createdAt),
    check("idempotency_keys_key_check", sql`length(${table.key}) BETWEEN 16 AND 64`),
    check("idempotency_keys_hash_check", sql`length(${table.requestHash}) = 64`),
  ],
)

/**
 * Fixed window counters for the public endpoints (the Better Auth `rate_limit` table is for sign-in only).
 * `bucket` names what is limited ("order:ip:1.2.3.4", "order:phone:+8801..."), `window_start` is the ISO UTC
 * start of the window. Stale windows are purged by the scheduled handler.
 */
export const rateLimitCounters = sqliteTable(
  "rate_limit_counters",
  {
    bucket: text("bucket").notNull(),
    windowStart: text("window_start").notNull(),
    count: integer("count").notNull(),
  },
  (table) => [primaryKey({ columns: [table.bucket, table.windowStart] }), check("rate_limit_counters_count_check", sql`${table.count} > 0`)],
)
