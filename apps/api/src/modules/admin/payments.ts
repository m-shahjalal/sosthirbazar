import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { eq, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import { createDb } from "../../database/client"
import { orderEvents, orders, payments } from "../../database/schema"
import { ConflictError, NotFoundError } from "../../lib/app-errors"
import { paymentFee } from "../../lib/payment-fee"
import { paymentMethodsResponseSchema, paymentMethodsSchema, readPaymentMethods, savePaymentMethods } from "../../lib/payment-methods"
import {
  duplicateTransaction,
  hasPendingManualChargeSql,
  isTransactionTaken,
  listPayments,
  manualProviderSql,
  orderSubtotalSql,
  orderTotalSql,
  resolvePaymentChoice,
} from "../../lib/payments"
import { fromPaisa } from "../../lib/money"
import { nowIso } from "../../lib/time"
import type { AppEnv } from "../../lib/types"

/**
 * Payment methods (Settings) and what the admin does with a manual payment on an order: verify it, retry
 * after a failure, or switch the order to cash on delivery. Permissions come from the path segment
 * (`settings` and `orders`, see auth/permissions.ts). Every change is one D1 batch gated on the data it
 * expects, so two admins acting at once cannot both apply.
 *
 * History notes written here are keys, translated by the admin UI: `payment.verified`, `payment.failed`,
 * `payment.retry`, `payment.switched_to_cod`, optionally followed by " | " and the admin's own text.
 */

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: errorSchema } } })
const idParams = z.object({ id: z.string() })

const paymentSchema = z.object({
  id: z.string(),
  kind: z.string(),
  provider: z.string(),
  methodNameBn: z.string().nullable(),
  methodNameEn: z.string().nullable(),
  merchantNumber: z.string().nullable(),
  senderNumber: z.string().nullable(),
  transactionId: z.string().nullable(),
  amount: z.number(),
  status: z.string(),
  paidAt: z.string().nullable(),
  verifiedBy: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  verifyNote: z.string().nullable(),
  createdAt: z.string(),
})
const paymentsResponse = z.object({
  paymentFee: z.number(),
  totalAmount: z.number(),
  payments: z.array(paymentSchema),
})

const verifyRoute = createRoute({
  method: "post",
  path: "/orders/{id}/payments/{paymentId}/verify",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string(), paymentId: z.string() }),
    body: { content: { "application/json": { schema: z.object({ status: z.enum(["paid", "failed"]), note: z.string().trim().max(300).optional() }) } } },
  },
  responses: {
    200: { description: "The payment after verification", content: { "application/json": { schema: paymentsResponse } } },
    404: errorResponse("Order or payment not found"),
    409: errorResponse("The payment is not pending"),
  },
})

const retryRoute = createRoute({
  method: "post",
  path: "/orders/{id}/payments",
  tags: ["Admin"],
  request: {
    params: idParams,
    body: {
      content: {
        "application/json": {
          schema: z.object({ method: z.string().min(1).max(32), senderNumber: z.string().max(30), transactionId: z.string().max(60) }),
        },
      },
    },
  },
  responses: {
    201: { description: "A new pending manual charge", content: { "application/json": { schema: paymentsResponse } } },
    400: errorResponse("Invalid method, sender number or TrxID"),
    404: errorResponse("Order not found"),
    409: errorResponse("A payment is already pending or paid, or the TrxID was used"),
  },
})

const switchRoute = createRoute({
  method: "post",
  path: "/orders/{id}/switch-to-cod",
  tags: ["Admin"],
  request: { params: idParams },
  responses: {
    200: { description: "The order now owes cash on delivery", content: { "application/json": { schema: paymentsResponse } } },
    404: errorResponse("Order not found"),
    409: errorResponse("The latest payment is not a failed manual payment"),
  },
})

/** Charges that are pending or paid: while one exists the order is not waiting for another payment attempt. */
const hasLiveChargeSql = (orderId: string) =>
  sql`exists (select 1 from payments p where p.order_id = ${orderId} and p.kind = 'charge' and p.status in ('pending', 'paid'))`

/** The latest charge of the order (by time, then insertion), as a status or a provider. */
const latestCharge = (column: "status" | "provider") =>
  sql.raw(`(select p.${column} from payments p where p.order_id = orders.id and p.kind = 'charge' order by p.created_at desc, p.rowid desc limit 1)`)

const eventNote = (key: string, note?: string | undefined) => (note ? `${key} | ${note}` : key)

async function snapshot(db: ReturnType<typeof createDb>, orderId: string) {
  const order = await db
    .select({ paymentFee: orders.paymentFee, totalAmount: orderTotalSql.mapWith(Number).as("total_amount") })
    .from(orders)
    .where(eq(orders.id, orderId))
    .get()
  if (!order) throw new NotFoundError("Order not found")
  const rows = await listPayments(db, orderId)
  return { paymentFee: fromPaisa(order.paymentFee), totalAmount: fromPaisa(order.totalAmount), payments: rows.map((row) => ({ ...row, amount: fromPaisa(row.amount) })) }
}

export const paymentsModule = new OpenAPIHono<AppEnv>()
  .openapi(
    createRoute({
      method: "get",
      path: "/settings/payment-methods",
      tags: ["Admin"],
      responses: { 200: { description: "Payment methods with how many payments each has", content: { "application/json": { schema: paymentMethodsResponseSchema } } } },
    }),
    async (c) => c.json({ methods: await readPaymentMethods(createDb(c.env.DB)) }, 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/settings/payment-methods",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: paymentMethodsSchema } } } },
      responses: {
        200: { description: "Saved payment methods", content: { "application/json": { schema: paymentMethodsResponseSchema } } },
        400: errorResponse("An enabled manual method lacks a number or instructions, or a field is invalid"),
        409: errorResponse("A method with payments cannot be removed"),
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const statements = await savePaymentMethods(db, c.req.valid("json").methods)
      try {
        await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
      } catch (error) {
        // A payment was placed with a method this save removes, between the check and the write (RESTRICT).
        const used = (await readPaymentMethods(db)).find((method) => method.paymentCount > 0 && !c.req.valid("json").methods.some((given) => given.code === method.code))
        if (used) throw new ConflictError(`${used.nameEn} has payments and cannot be removed. Turn it off instead.`, "METHOD_IN_USE", { method: used.code })
        throw error
      }
      return c.json({ methods: await readPaymentMethods(db) }, 200)
    },
  )
  .openapi(verifyRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id, paymentId } = c.req.valid("param")
    const { status, note } = c.req.valid("json")
    const actor = c.get("authUser")?.id ?? null
    const now = nowIso()

    const target = await db.select({ id: payments.id }).from(payments).where(sql`${payments.id} = ${paymentId} and ${payments.orderId} = ${id}`).get()
    if (!target) throw new NotFoundError("Payment not found")

    // Both statements are gated on the payment still being a pending manual charge; the event goes first so
    // that it exists exactly when the update below applies (one transaction, nothing interleaves).
    const stillPending = sql`exists (select 1 from payments p where p.id = ${paymentId} and p.order_id = ${id} and p.kind = 'charge' and p.status = 'pending' and p.provider in ${manualProviderSql})`
    const results = (await db.batch([
      db.insert(orderEvents).select(
        db
          .select({
            id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
            orderId: sql<string>`orders.id`.as("order_id"),
            toStatus: sql<string>`orders.order_status`.as("to_status"),
            actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
            note: sql<string | null>`${eventNote(status === "paid" ? "payment.verified" : "payment.failed", note)}`.as("note"),
            createdAt: sql<string>`${now}`.as("created_at"),
          })
          .from(orders)
          .where(sql`orders.id = ${id} and ${stillPending}`),
      ),
      db
        .update(payments)
        .set({
          status,
          paidAt: status === "paid" ? now : null,
          verifiedByUserId: actor,
          verifiedAt: now,
          verifyNote: note || null,
        })
        .where(sql`${payments.id} = ${paymentId} and ${payments.orderId} = ${id} and ${payments.kind} = 'charge' and ${payments.status} = 'pending' and ${payments.provider} in ${manualProviderSql}`)
        .returning({ id: payments.id }),
    ])) as [unknown, { id: string }[]]
    if (results[1].length === 0) throw new ConflictError("This payment was already verified or is not a manual payment", "PAYMENT_NOT_PENDING")
    return c.json(await snapshot(db, id), 200)
  })
  .openapi(retryRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    const actor = c.get("authUser")?.id ?? null

    const order = await db
      .select({
        orderStatus: orders.orderStatus,
        base: sql<number>`(${orderSubtotalSql} - orders.discount_amount + orders.delivery_fee)`.mapWith(Number).as("base"),
      })
      .from(orders)
      .where(eq(orders.id, id))
      .get()
    if (!order) throw new NotFoundError("Order not found")
    if (order.orderStatus !== "pending") throw new ConflictError("Only an order that is still pending can take a new payment", "ORDER_NOT_PENDING")
    const choice = await resolvePaymentChoice(db, body)
    if (choice.method.kind !== "manual") throw new ConflictError("Use switch to cash on delivery for cash on delivery", "METHOD_NOT_MANUAL")
    const fee = paymentFee(order.base, choice.method.feeType, choice.method.feeValue)
    const now = nowIso()
    const paymentId = crypto.randomUUID()
    const open = sql`orders.id = ${id} and orders.order_status = 'pending' and not ${hasLiveChargeSql(id)}`
    try {
      await db.batch([
        // The failed method's fee belonged to it; the new method brings its own (see README, payment_fee).
        db.update(orders).set({ paymentFee: fee, updatedAt: now }).where(sql`orders.id = ${id} and orders.order_status = 'pending' and not ${hasLiveChargeSql(id)}`),
        db.insert(payments).select(
          db
            .select({
              id: sql<string>`${paymentId}`.as("id"),
              orderId: sql<string>`orders.id`.as("order_id"),
              kind: sql<string>`'charge'`.as("kind"),
              provider: sql<string>`${choice.method.code}`.as("provider"),
              transactionId: sql<string | null>`${choice.transactionId}`.as("transaction_id"),
              methodNameBn: sql<string | null>`${choice.method.nameBn}`.as("method_name_bn"),
              methodNameEn: sql<string | null>`${choice.method.nameEn}`.as("method_name_en"),
              merchantNumberSnapshot: sql<string | null>`${choice.method.merchantNumber}`.as("merchant_number_snapshot"),
              senderNumber: sql<string | null>`${choice.senderNumber}`.as("sender_number"),
              verifiedByUserId: sql<string | null>`null`.as("verified_by_user_id"),
              verifiedAt: sql<string | null>`null`.as("verified_at"),
              verifyNote: sql<string | null>`null`.as("verify_note"),
              returnId: sql<string | null>`null`.as("return_id"),
              amount: orderTotalSql.as("amount"),
              status: sql<string>`'pending'`.as("status"),
              paidAt: sql<string | null>`null`.as("paid_at"),
              createdAt: sql<string>`${now}`.as("created_at"),
            })
            .from(orders)
            .where(open),
        ),
        db.insert(orderEvents).select(
          db
            .select({
              id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
              orderId: sql<string>`orders.id`.as("order_id"),
              toStatus: sql<string>`orders.order_status`.as("to_status"),
              actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
              note: sql<string | null>`${"payment.retry"}`.as("note"),
              createdAt: sql<string>`${now}`.as("created_at"),
            })
            .from(orders)
            .where(sql`orders.id = ${id} and exists (select 1 from payments p where p.id = ${paymentId})`),
        ),
      ])
    } catch (error) {
      if (await isTransactionTaken(db, choice.method.code, choice.transactionId ?? "")) throw duplicateTransaction()
      throw error
    }
    const created = await db.select({ id: payments.id }).from(payments).where(eq(payments.id, paymentId)).get()
    if (!created) throw new ConflictError("This order already has a pending or paid payment", "PAYMENT_EXISTS")
    return c.json(await snapshot(db, id), 201)
  })
  .openapi(switchRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const actor = c.get("authUser")?.id ?? null
    const now = nowIso()

    const order = await db.select({ orderStatus: orders.orderStatus }).from(orders).where(eq(orders.id, id)).get()
    if (!order) throw new NotFoundError("Order not found")

    // Allowed only while the order is pending, nothing is pending or paid, and the latest charge is a failed manual one.
    const switchable = sql`orders.id = ${id} and orders.order_status = 'pending' and not ${hasLiveChargeSql(id)}
      and ${latestCharge("status")} = 'failed' and ${latestCharge("provider")} in ${manualProviderSql}`
    const results = (await db.batch([
      // The fee belonged to the manual method, so it leaves the total; the new COD charge is for the total without it.
      db.update(orders).set({ paymentFee: 0, updatedAt: now }).where(switchable).returning({ id: orders.id }),
      db.insert(payments).select(
        db
          .select({
            id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
            orderId: sql<string>`orders.id`.as("order_id"),
            kind: sql<string>`'charge'`.as("kind"),
            provider: sql<string>`'cod'`.as("provider"),
            transactionId: sql<string | null>`null`.as("transaction_id"),
            methodNameBn: sql<string | null>`(select pm.name_bn from payment_methods pm where pm.code = 'cod')`.as("method_name_bn"),
            methodNameEn: sql<string | null>`(select pm.name_en from payment_methods pm where pm.code = 'cod')`.as("method_name_en"),
            merchantNumberSnapshot: sql<string | null>`null`.as("merchant_number_snapshot"),
            senderNumber: sql<string | null>`null`.as("sender_number"),
            verifiedByUserId: sql<string | null>`null`.as("verified_by_user_id"),
            verifiedAt: sql<string | null>`null`.as("verified_at"),
            verifyNote: sql<string | null>`null`.as("verify_note"),
            returnId: sql<string | null>`null`.as("return_id"),
            amount: orderTotalSql.as("amount"),
            status: sql<string>`'pending'`.as("status"),
            paidAt: sql<string | null>`null`.as("paid_at"),
            createdAt: sql<string>`${now}`.as("created_at"),
          })
          .from(orders)
          // The update above made the order payable by COD; a second concurrent switch finds a pending COD charge here and does nothing.
          .where(sql`orders.id = ${id} and orders.order_status = 'pending' and orders.payment_fee = 0 and not ${hasLiveChargeSql(id)}
            and ${latestCharge("status")} = 'failed' and ${latestCharge("provider")} in ${manualProviderSql}`),
      ),
      db.insert(orderEvents).select(
        db
          .select({
            id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
            orderId: sql<string>`orders.id`.as("order_id"),
            toStatus: sql<string>`orders.order_status`.as("to_status"),
            actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
            note: sql<string | null>`${"payment.switched_to_cod"}`.as("note"),
            createdAt: sql<string>`${now}`.as("created_at"),
          })
          .from(orders)
          .where(sql`orders.id = ${id} and exists (select 1 from payments p where p.order_id = orders.id and p.kind = 'charge' and p.provider = 'cod' and p.status = 'pending' and p.created_at = ${now})`),
      ),
    ])) as [{ id: string }[], unknown, unknown]
    if (results[0].length === 0) throw new ConflictError("Only an order whose manual payment failed can be switched to cash on delivery", "NOT_SWITCHABLE")
    return c.json(await snapshot(db, id), 200)
  })
