import { sql } from "drizzle-orm"
import { type AnySQLiteColumn, check, foreignKey, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { user } from "./auth.schema"
import { addresses, customers } from "./customer.schema"
import { deliveryZones } from "./delivery-zone.schema"
import { discounts } from "./discount.schema"
import { createdAt, now, oneOf, updatedAt } from "./shared"
import { variants } from "./variant.schema"

export const orderChannels = ["storefront", "pos", "phone"] as const
export const orderStatuses = [
  "pending",
  "confirmed",
  "processing",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "refunded",
] as const
export type OrderChannel = (typeof orderChannels)[number]
export type OrderStatus = (typeof orderStatuses)[number]

/**
 * An order. Facts of the sale (delivery_fee, discount_amount, the customer and address snapshots)
 * are stored as they were at the time; everything computable is not: the subtotal is the sum of the
 * line items, the total is subtotal - discount_amount + delivery_fee + payment_fee, the payment status and method
 * come from `payments`, and the promo code from `discounts`. See database/README.md.
 */
export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    orderNumber: text("order_number").notNull().unique(),
    channel: text("channel", { enum: orderChannels }).notNull().default("storefront"),
    customerId: text("customer_id").references(() => customers.id, { onDelete: "restrict" }),
    shippingAddressId: text("shipping_address_id"),
    /**
     * The zone the order was priced for. With an address it must be that address's zone: the composite
     * foreign key below makes the pair (address, zone) point at addresses(id, delivery_zone_id), and
     * RESTRICT stops the address (or its zone) from being deleted or moved afterwards, so the order
     * keeps both. The address text is also frozen in shipping_address_snapshot.
     */
    deliveryZoneId: text("delivery_zone_id").references(() => deliveryZones.id, { onDelete: "restrict" }),
    /** Discounts are soft deleted (deleted_at), so the code stays reachable through this key. */
    discountId: text("discount_id").references(() => discounts.id, { onDelete: "restrict" }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    shippingAddressSnapshot: text("shipping_address_snapshot"),
    orderStatus: text("order_status", { enum: orderStatuses }).notNull().default("pending"),
    deliveryFee: integer("delivery_fee").notNull().default(0),
    discountAmount: integer("discount_amount").notNull().default(0),
    /** The manual payment method's fee at placement (a sale fact like delivery_fee). Reset to 0 when the order is switched to cash on delivery. */
    paymentFee: integer("payment_fee").notNull().default(0),
    notes: text("notes"),
    placedAt: text("placed_at").notNull().default(now),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_orders_status_placed").on(table.orderStatus, table.placedAt),
    index("idx_orders_placed").on(table.placedAt),
    index("idx_orders_customer").on(table.customerId),
    index("idx_orders_phone").on(table.customerPhone),
    index("idx_orders_discount").on(table.discountId),
    index("idx_orders_zone").on(table.deliveryZoneId),
    foreignKey({
      name: "orders_address_zone_fk",
      columns: [table.shippingAddressId, table.deliveryZoneId],
      foreignColumns: [addresses.id, addresses.deliveryZoneId],
    }).onDelete("restrict"),
    check("orders_address_zone_check", sql`${table.shippingAddressId} IS NULL OR ${table.deliveryZoneId} IS NOT NULL`),    check("orders_amounts_check", sql`${table.deliveryFee} >= 0 AND ${table.discountAmount} >= 0`),
    check("orders_payment_fee_check", sql`${table.paymentFee} >= 0`),
    check("orders_channel_check", oneOf(table.channel, orderChannels)),
    check("orders_order_status_check", oneOf(table.orderStatus, orderStatuses)),
  ],
)

export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    /** Variant title at the time of the sale ("500 g / Pack of 2"), null for a variant without options. */
    variantTitle: text("variant_title"),
    unitLabel: text("unit_label").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: integer("unit_price").notNull(),
    /** Cost per item at the time of the sale (a sale fact: the variant's cost changes later). Null when unknown. */
    unitCost: integer("unit_cost"),
  },
  (table) => [
    uniqueIndex("uq_order_items_order_variant").on(table.orderId, table.variantId),
    index("idx_order_items_variant").on(table.variantId),
    check("order_items_cost_check", sql`${table.unitCost} IS NULL OR ${table.unitCost} >= 0`),
    check("order_items_quantity_check", sql`${table.quantity} > 0`),
    check("order_items_price_check", sql`${table.unitPrice} >= 0`),
  ],
)

/**
 * Order status history, one row per transition (written in the same batch as the change). The status
 * an order moved from is the previous row's to_status, derived with lag() (see the admin order query);
 * it is not stored.
 */
export const orderEvents = sqliteTable(
  "order_events",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    toStatus: text("to_status", { enum: orderStatuses }).notNull(),
    actorUserId: text("actor_user_id").references((): AnySQLiteColumn => user.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (table) => [
    index("idx_order_events_order").on(table.orderId, table.createdAt),
    check("order_events_to_check", oneOf(table.toStatus, orderStatuses)),
  ],
)

export type Order = typeof orders.$inferSelect
export type OrderItem = typeof orderItems.$inferSelect
