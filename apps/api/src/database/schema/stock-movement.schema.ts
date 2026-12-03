import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { user } from "./auth.schema"
import { orders } from "./order.schema"
import { createdAt, oneOf } from "./shared"
import { variants } from "./variant.schema"

export const stockReasons = ["count", "received", "damaged", "expired", "correction", "order", "cancel", "refund"] as const
export type StockReason = (typeof stockReasons)[number]

/** Every stock change, written in the same batch as the change itself. delta is signed. */
export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: text("id").primaryKey(),
    variantId: text("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    reason: text("reason", { enum: stockReasons }).notNull(),
    /** Set exactly for the reasons that come from an order (order, cancel, refund). RESTRICT keeps the ledger whole. */
    orderId: text("order_id").references(() => orders.id, { onDelete: "restrict" }),
    /** Free text, e.g. "Opening balance" for the row that reconciled the ledger with pre-ledger stock. */
    note: text("note"),
    /** The admin who made the change (an adjustment, or the cancel or refund that restocked). Null for storefront orders, opening balances and rows from before this was recorded. */
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("idx_stock_movements_variant").on(table.variantId, table.createdAt),
    index("idx_stock_movements_order").on(table.orderId),
    check("stock_movements_delta_check", sql`${table.delta} <> 0`),
    check("stock_movements_reason_check", oneOf(table.reason, stockReasons)),
    // Reason decides the sign of delta and whether an order is involved.
    check(
      "stock_movements_reason_rules_check",
      sql`(${table.reason} = 'order' AND ${table.delta} < 0 AND ${table.orderId} IS NOT NULL)
        OR (${table.reason} IN ('cancel', 'refund') AND ${table.delta} > 0 AND ${table.orderId} IS NOT NULL)
        OR (${table.reason} = 'received' AND ${table.delta} > 0 AND ${table.orderId} IS NULL)
        OR (${table.reason} IN ('damaged', 'expired') AND ${table.delta} < 0 AND ${table.orderId} IS NULL)
        OR (${table.reason} IN ('count', 'correction') AND ${table.orderId} IS NULL)`,
    ),
  ],
)
