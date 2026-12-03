import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { user } from "./auth.schema"
import { orders } from "./order.schema"
import { orderReturns } from "./return.schema"
import { createdAt, oneOf, updatedAt } from "./shared"

export const paymentStatuses = ["pending", "paid", "failed", "refunded", "cancelled"] as const
export const paymentKinds = ["charge", "refund"] as const
export const paymentMethodKinds = ["cod", "manual"] as const
export const paymentAccountTypes = ["personal", "agent", "merchant"] as const
export const paymentFeeTypes = ["none", "fixed", "percent"] as const
/** What an order's payment looks like as a whole. Derived from its payments rows, never stored (lib/payments.ts). */
export const orderPaymentStatuses = ["pending", "paid", "failed", "refunded"] as const
export type PaymentStatus = (typeof paymentStatuses)[number]
export type PaymentKind = (typeof paymentKinds)[number]
/** A payment method is a row of `payment_methods` (the owner can add more), so its code is a plain string. */
export type PaymentMethod = string
export type PaymentMethodKind = (typeof paymentMethodKinds)[number]
export type PaymentAccountType = (typeof paymentAccountTypes)[number]
export type PaymentFeeType = (typeof paymentFeeTypes)[number]
export type OrderPaymentStatus = (typeof orderPaymentStatuses)[number]

/**
 * The methods a customer can pay with: cash on delivery (kind `cod`, exactly one row) and manual mobile
 * banking such as bKash, Nagad, Rocket (kind `manual`, the owner can add more). The customer sends money to
 * `merchant_number` and enters the sender number and TrxID at checkout; the admin verifies it. A method that
 * has payments is disabled, never deleted (`payments.provider` is RESTRICT).
 * The fee rule is `fee_type` + `fee_value`: fixed is paisa, percent is basis points (150 = 1.5 percent).
 */
export const paymentMethodSettings = sqliteTable(
  "payment_methods",
  {
    code: text("code").primaryKey(),
    kind: text("kind", { enum: paymentMethodKinds }).notNull().default("manual"),
    nameBn: text("name_bn").notNull(),
    nameEn: text("name_en").notNull(),
    merchantNumber: text("merchant_number"),
    accountType: text("account_type", { enum: paymentAccountTypes }),
    instructionsBn: text("instructions_bn"),
    instructionsEn: text("instructions_en"),
    feeType: text("fee_type", { enum: paymentFeeTypes }).notNull().default("none"),
    feeValue: integer("fee_value").notNull().default(0),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_payment_methods_cod").on(table.kind).where(sql`${table.kind} = 'cod'`),
    check("payment_methods_code_check", sql`length(${table.code}) > 0 AND ${table.code} = lower(${table.code}) AND ${table.code} NOT GLOB '*[^a-z0-9_-]*'`),
    check("payment_methods_kind_check", oneOf(table.kind, paymentMethodKinds)),
    check("payment_methods_names_check", sql`length(trim(${table.nameBn})) > 0 AND length(trim(${table.nameEn})) > 0`),
    check("payment_methods_account_type_check", sql`${table.accountType} IS NULL OR ${table.accountType} IN ('personal', 'agent', 'merchant')`),
    check("payment_methods_fee_type_check", oneOf(table.feeType, paymentFeeTypes)),
    check(
      "payment_methods_fee_check",
      sql`${table.feeValue} >= 0 AND (${table.feeType} <> 'none' OR ${table.feeValue} = 0) AND (${table.feeType} <> 'percent' OR ${table.feeValue} <= 10000)`,
    ),
    check(
      "payment_methods_cod_check",
      sql`${table.kind} <> 'cod' OR (${table.code} = 'cod' AND ${table.feeType} = 'none' AND ${table.merchantNumber} IS NULL AND ${table.accountType} IS NULL)`,
    ),
    check(
      "payment_methods_enabled_manual_check",
      sql`${table.kind} = 'cod' OR ${table.enabled} = 0 OR (length(trim(coalesce(${table.merchantNumber}, ''))) > 0 AND ${table.accountType} IS NOT NULL AND length(trim(coalesce(${table.instructionsBn}, ''))) > 0 AND length(trim(coalesce(${table.instructionsEn}, ''))) > 0)`,
    ),
  ],
)

/**
 * Money movements against an order: charges (money in) and refunds (money out). The single source
 * of truth for an order's payment status and method; see lib/payments.ts.
 * Charge statuses: pending, paid, failed, cancelled. Refund statuses: pending, refunded, failed, cancelled.
 */
export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: paymentKinds }).notNull().default("charge"),
    provider: text("provider")
      .notNull()
      .default("cod")
      .references(() => paymentMethodSettings.code, { onDelete: "restrict" }),
    /** Manual charges: the TrxID, stored upper case without spaces so the unique index below is the duplicate guard. */
    transactionId: text("transaction_id"),
    /** Facts of the sale, written at placement and never updated: what the method was called and where the money was asked to go. */
    methodNameBn: text("method_name_bn"),
    methodNameEn: text("method_name_en"),
    merchantNumberSnapshot: text("merchant_number_snapshot"),
    /** The number the customer sent from (+8801...). Manual charges only. */
    senderNumber: text("sender_number"),
    verifiedByUserId: text("verified_by_user_id").references(() => user.id, { onDelete: "set null" }),
    verifiedAt: text("verified_at"),
    verifyNote: text("verify_note"),
    /** Refunds recorded by a partial or whole return point at that return; null for every other payment. */
    returnId: text("return_id").references(() => orderReturns.id, { onDelete: "restrict" }),
    amount: integer("amount").notNull(),
    status: text("status", { enum: paymentStatuses }).notNull().default("pending"),
    paidAt: text("paid_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("idx_payments_order").on(table.orderId, table.kind, table.status),
    index("idx_payments_verified_by").on(table.verifiedByUserId),
    index("idx_payments_return").on(table.returnId),
    uniqueIndex("uq_payments_provider_txn").on(table.provider, table.transactionId).where(sql`${table.transactionId} IS NOT NULL`),
    check("payments_amount_check", sql`${table.amount} >= 0`),
    check("payments_kind_check", oneOf(table.kind, paymentKinds)),
    check("payments_status_check", oneOf(table.status, paymentStatuses)),
    check(
      "payments_manual_fields_check",
      sql`${table.kind} = 'refund' OR ${table.provider} = 'cod' OR (${table.senderNumber} IS NOT NULL AND ${table.transactionId} IS NOT NULL)`,
    ),
    check(
      "payments_verified_check",
      sql`${table.kind} = 'refund' OR ${table.provider} = 'cod' OR ${table.status} NOT IN ('paid', 'failed') OR ${table.verifiedAt} IS NOT NULL`,
    ),
    check("payments_kind_status_check", sql`(${table.kind} = 'charge' AND ${table.status} <> 'refunded') OR (${table.kind} = 'refund' AND ${table.status} <> 'paid')`),
  ],
)
