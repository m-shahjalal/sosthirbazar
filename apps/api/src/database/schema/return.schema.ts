import { sql } from "drizzle-orm"
import { type AnySQLiteColumn, check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { user } from "./auth.schema"
import { orderItems, orders } from "./order.schema"
import { createdAt, oneOf } from "./shared"

export const returnDispositions = ["restock", "damaged"] as const
export type ReturnDisposition = (typeof returnDispositions)[number]

/**
 * A return recorded against a delivered order. The refund itself is a `payments` row of kind refund that
 * points here (payments.return_id); its amount is the suggested value (line price less the line's share of the
 * discount, plus the delivery and payment fee on a whole-order return) or the admin's override, in which
 * case `refund_override_reason` says why. Returned quantities per line are never stored as a total.
 */
export const orderReturns = sqliteTable(
  "order_returns",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id").references((): AnySQLiteColumn => user.id, { onDelete: "set null" }),
    note: text("note"),
    refundOverrideReason: text("refund_override_reason"),
    createdAt: createdAt(),
  },
  (table) => [
    index("idx_order_returns_order").on(table.orderId, table.createdAt),
    index("idx_order_returns_actor").on(table.actorUserId),
    check("order_returns_override_reason_check", sql`${table.refundOverrideReason} IS NULL OR length(trim(${table.refundOverrideReason})) > 0`),
  ],
)

export const orderReturnItems = sqliteTable(
  "order_return_items",
  {
    id: text("id").primaryKey(),
    returnId: text("return_id")
      .notNull()
      .references(() => orderReturns.id, { onDelete: "cascade" }),
    orderItemId: text("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    /** restock: the unit goes back on the shelf (ledger row, reason refund). damaged: it is written off, stock is unchanged. */
    disposition: text("disposition", { enum: returnDispositions }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_order_return_items_return_item").on(table.returnId, table.orderItemId),
    index("idx_order_return_items_item").on(table.orderItemId),
    check("order_return_items_quantity_check", sql`${table.quantity} > 0`),
    check("order_return_items_disposition_check", oneOf(table.disposition, returnDispositions)),
  ],
)

export type OrderReturn = typeof orderReturns.$inferSelect
