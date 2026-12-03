import { sql } from "drizzle-orm"
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { createdAt, oneOf, updatedAt } from "./shared"

export const discountTypes = ["percentage", "fixed", "free_delivery"] as const
/** Stored: only the admin's switch. What customers see (scheduled, expired) is derived, see lib/discounts.ts. */
export const discountStatuses = ["active", "disabled"] as const
/** Derived from the switch, the dates and the number of orders that used the code (never stored). */
export const effectiveDiscountStatuses = ["active", "scheduled", "expired", "disabled"] as const
export type DiscountType = (typeof discountTypes)[number]
export type DiscountStatus = (typeof discountStatuses)[number]
export type EffectiveDiscountStatus = (typeof effectiveDiscountStatuses)[number]

export const discounts = sqliteTable(
  "discounts",
  {
    id: text("id").primaryKey(),
    /** Stored uppercase; uniqueness is case-insensitive. */
    code: text("code"),
    name: text("name").notNull(),
    description: text("description"),
    type: text("type", { enum: discountTypes }).notNull(),
    value: real("value").notNull().default(0),
    minOrderAmount: integer("min_order_amount").notNull().default(0),
    maxDiscountAmount: integer("max_discount_amount"),
    /** Maximum number of orders that may use the code. The number used is count(orders.discount_id), never stored; triggers enforce the limit. */
    usageLimit: integer("usage_limit"),
    /** Dhaka calendar dates, YYYY-MM-DD. */
    startsAt: text("starts_at"),
    endsAt: text("ends_at"),
    status: text("status", { enum: discountStatuses }).notNull().default("active"),
    /** Soft delete: orders keep pointing at the discount, so its code never disappears. */
    deletedAt: text("deleted_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_discounts_code").on(sql`upper(${table.code})`).where(sql`${table.deletedAt} IS NULL`),
    check("discounts_value_check", sql`${table.value} >= 0 AND (${table.type} <> 'percentage' OR (${table.value} > 0 AND ${table.value} <= 100)) AND (${table.type} <> 'fixed' OR (${table.value} > 0 AND ${table.value} = CAST(${table.value} AS INTEGER)))`),
    check("discounts_min_order_check", sql`${table.minOrderAmount} >= 0`),
    check("discounts_max_discount_check", sql`${table.maxDiscountAmount} IS NULL OR (${table.maxDiscountAmount} > 0 AND ${table.type} = 'percentage')`),
    check("discounts_usage_check", sql`${table.usageLimit} IS NULL OR ${table.usageLimit} > 0`),
    check("discounts_starts_at_check", sql`${table.startsAt} IS NULL OR date(${table.startsAt}) IS ${table.startsAt}`),
    check("discounts_ends_at_check", sql`${table.endsAt} IS NULL OR (date(${table.endsAt}) IS ${table.endsAt} AND (${table.startsAt} IS NULL OR ${table.endsAt} >= ${table.startsAt}))`),
    index("idx_discounts_status").on(table.status),
    check("discounts_type_check", oneOf(table.type, discountTypes)),
    check("discounts_status_check", oneOf(table.status, discountStatuses)),
  ],
)

export type Discount = typeof discounts.$inferSelect
