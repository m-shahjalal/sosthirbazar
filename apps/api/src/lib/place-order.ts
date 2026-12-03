import type { D1Database } from "@cloudflare/workers-types"
import { and, eq, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import { createDb, type Db } from "../database/client"
import { rawBatchItem } from "../database/raw-batch"
import { addresses, customers, deliveryZones, idempotencyKeys, orderEvents, orders, payments, products, units, variants } from "../database/schema"
import { AppError, BadRequestError, ConflictError, NotFoundError } from "./app-errors"
import { evaluateDiscount, isDiscountExhausted } from "./discounts"
import { claimKey, hashRequest, inProgress, keyReused, releaseClaim, waitForOrder } from "./idempotency"
import { generateOrderNumber } from "./order-number"
import { paymentFee } from "./payment-fee"
import { duplicateTransaction, isTransactionTaken, orderMoney, resolvePaymentChoice } from "./payments"
import { normalizePhone } from "./phone"
import { nowIso } from "./time"
import { formatUnitLabel } from "./units"
import { loadVariantTitles } from "./variants"

const MAX_ORDER_ATTEMPTS = 5

export interface PlaceOrderInput {
  customerName: string
  customerPhone: string
  discountCode?: string | undefined
  deliveryZoneId: string
  deliveryAddress: string
  notes?: string | undefined
  payment?: { method: string; senderNumber?: string | undefined; transactionId?: string | undefined } | undefined
  items: { variantId: string; quantity: number }[]
}

export interface PlaceOrderContext {
  d1: D1Database
  channel: "storefront" | "phone"
  /** The signed-in staff member for a phone order; the first order event carries it. */
  actorUserId: string | null
  idempotencyKey: string
  /** Called for a request that is going to create an order (not for a replay), with the normalised phone. Throws to refuse. */
  beforePlace?: (phone: string) => Promise<void>
}

/** Paisa, as the database holds them. The routes convert to taka. */
export interface PlacedOrder {
  id: string
  orderNumber: string
  subtotalAmount: number
  deliveryFee: number
  discountAmount: number
  paymentFee: number
  totalAmount: number
  payment: { method: string; status: "pending" }
}

/** What an order looked like when it was placed, rebuilt from the order itself (the idempotent replay of a placement). */
export async function readPlacedOrder(db: Db, orderId: string): Promise<PlacedOrder> {
  const row = await db
    .select({ id: orders.id, orderNumber: orders.orderNumber, deliveryFee: orders.deliveryFee, discountAmount: orders.discountAmount, paymentFee: orders.paymentFee, ...orderMoney })
    .from(orders)
    .where(eq(orders.id, orderId))
    .get()
  if (!row) throw new NotFoundError("Order not found")
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    subtotalAmount: row.subtotalAmount,
    deliveryFee: row.deliveryFee,
    discountAmount: row.discountAmount,
    paymentFee: row.paymentFee,
    totalAmount: row.totalAmount,
    payment: { method: row.paymentMethod, status: "pending" },
  }
}

/**
 * After a failed order batch (which rolled back completely), find out why from the data itself,
 * not from error text: not enough stock, promo code used up, or an order number collision.
 */
async function diagnoseOrderFailure(
  db: Db,
  lines: { variantId: string; quantity: number }[],
  discountId: string | null,
  orderNumber: string,
): Promise<"stock" | "discount" | "order_number" | "unknown"> {
  const stock = await db
    .select({ id: variants.id, stockQuantity: variants.stockQuantity, continueSelling: variants.continueSelling })
    .from(variants)
    .where(sql`${variants.id} in (select value from json_each(${JSON.stringify(lines.map((line) => line.variantId))}))`)
  const have = new Map(stock.map((row) => [row.id, row]))
  // A variant that continues selling is never short; one that is not found is short too.
  if (lines.some((line) => { const row = have.get(line.variantId); return !row || (!row.continueSelling && row.stockQuantity < line.quantity) })) return "stock"
  if (discountId) {
    if (await isDiscountExhausted(db, discountId)) return "discount"
  }
  const taken = await db.select({ id: orders.id }).from(orders).where(eq(orders.orderNumber, orderNumber)).get()
  return taken ? "order_number" : "unknown"
}

/**
 * Places an order (storefront checkout and admin phone orders share it). The request carries an idempotency key:
 * a repeat of the same request returns the order of the first one (`replayed`), the same key with another body is a
 * 409, and any number of identical parallel requests create exactly one order. Everything the order touches (customer,
 * address, order, lines, stock, ledger, payment, and the key's order id) is one D1 batch, one transaction.
 */
export async function placeOrder(ctx: PlaceOrderContext, body: PlaceOrderInput): Promise<{ replayed: boolean; order: PlacedOrder }> {
  const db = createDb(ctx.d1)

  const phone = normalizePhone(body.customerPhone)
  if (!phone) throw new BadRequestError("Enter a valid Bangladeshi mobile number, like 01712345678")

  // The same variant twice in a cart is one line.
  const wanted = new Map<string, number>()
  for (const item of body.items) wanted.set(item.variantId, (wanted.get(item.variantId) ?? 0) + item.quantity)

  const requestHash = await hashRequest({
    channel: ctx.channel,
    name: body.customerName.trim(),
    phone,
    zone: body.deliveryZoneId,
    address: body.deliveryAddress.trim(),
    code: body.discountCode?.trim().toUpperCase() ?? null,
    notes: body.notes ?? null,
    payment: body.payment ? { method: body.payment.method, sender: body.payment.senderNumber ? (normalizePhone(body.payment.senderNumber) ?? body.payment.senderNumber) : null, trx: body.payment.transactionId?.trim().toUpperCase() ?? null } : null,
    items: [...wanted].sort(([a], [b]) => (a < b ? -1 : 1)),
  })

  for (let round = 0; ; round++) {
    let claim = await claimKey(db, ctx.idempotencyKey, requestHash)
    if (claim.state === "in_progress") {
      const settled = await waitForOrder(db, ctx.idempotencyKey, requestHash)
      if (settled.state === "released" && round < 5) continue
      if (settled.state === "released") throw inProgress()
      claim = settled
    }
    if (claim.state === "replay") return { replayed: true, order: await readPlacedOrder(db, claim.orderId) }
    if (claim.state === "mismatch") throw keyReused()
    if (claim.state === "in_progress") throw inProgress()
    break
  }

  try {
    await ctx.beforePlace?.(phone)
    return { replayed: false, order: await create(ctx, db, body, phone, wanted) }
  } catch (error) {
    // Nothing was created: give the key up so the customer can retry (for example after fixing the cart).
    await releaseClaim(db, ctx.idempotencyKey)
    throw error
  }
}

async function create(ctx: PlaceOrderContext, db: Db, body: PlaceOrderInput, phone: string, wanted: Map<string, number>): Promise<PlacedOrder> {
  const zone = await db
    .select()
    .from(deliveryZones)
    .where(and(eq(deliveryZones.id, body.deliveryZoneId), eq(deliveryZones.status, "active")))
    .get()
  if (!zone) throw new BadRequestError("Invalid delivery zone")

  const blocked = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.phone, phone), eq(customers.status, "blocked")))
    .get()
  if (blocked) throw new AppError("This phone number cannot place orders", 403, "FORBIDDEN")

  const found = await db
    .select({
      id: variants.id,
      productName: products.name,
      price: variants.price,
      costPrice: variants.costPrice,
      unitQuantity: variants.unitQuantity,
      symbolBn: units.symbolBn,
      symbolEn: units.symbolEn,
      stockQuantity: variants.stockQuantity,
      continueSelling: variants.continueSelling,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .innerJoin(units, eq(units.id, variants.unitId))
    .where(
      and(
        sql`${variants.id} in (select value from json_each(${JSON.stringify([...wanted.keys()])}))`,
        eq(variants.status, "active"),
        eq(products.status, "active"),
      ),
    )
  const byId = new Map(found.map((variant) => [variant.id, variant]))
  const titles = await loadVariantTitles(db, found.map((variant) => variant.id))

  const orderId = crypto.randomUUID()
  let subtotalAmount = 0 // paisa
  const lines = [...wanted].map(([variantId, quantity]) => {
    const variant = byId.get(variantId)
    if (!variant) throw new BadRequestError(`Item ${variantId} is unavailable`, "VARIANT_UNAVAILABLE", { variantId })
    const title = titles.get(variantId)?.bn ?? ""
    const label = title ? `${variant.productName} - ${title}` : variant.productName
    if (quantity > 100) throw new BadRequestError(`Too many of ${label} in one order`)
    // A variant that continues selling is ordered past zero (backorder); any other must have the stock.
    if (!variant.continueSelling && variant.stockQuantity < quantity) throw new ConflictError(`Insufficient stock for ${label}`, "OUT_OF_STOCK", { variantId })
    subtotalAmount += variant.price * quantity
    return {
      id: crypto.randomUUID(),
      orderId,
      variantId: variant.id,
      productName: variant.productName,
      variantTitle: title || null,
      unitLabel: formatUnitLabel(variant.unitQuantity, variant, "bn"),
      quantity,
      unitPrice: variant.price,
      unitCost: variant.costPrice,
    }
  })

  // Same rules as /discounts/validate. The promo is applied to the subtotal; the free-delivery
  // threshold is judged on the subtotal before the promo.
  let discountAmount = 0
  let discountId: string | null = null
  let freeDelivery = false
  if (body.discountCode) {
    const evaluation = await evaluateDiscount(db, body.discountCode, subtotalAmount)
    if (!evaluation.valid) throw new BadRequestError(evaluation.message)
    discountAmount = evaluation.discountAmount
    discountId = evaluation.discount.id
    freeDelivery = evaluation.freeDelivery
  }
  const deliveryFee = freeDelivery || subtotalAmount >= zone.freeDeliveryThreshold ? 0 : zone.deliveryFee
  const payableBeforeFee = subtotalAmount - discountAmount + deliveryFee
  // The method is checked after the cart so that stock and promo errors come first; a manual method needs something to pay.
  const choice = await resolvePaymentChoice(db, body.payment ?? { method: "cod" })
  if (choice.method.kind === "manual" && payableBeforeFee === 0) throw new BadRequestError("Nothing to pay for this order, choose cash on delivery", "PAYMENT_NOT_NEEDED", { field: "method" })
  const methodFee = paymentFee(payableBeforeFee, choice.method.feeType, choice.method.feeValue)
  const totalAmount = payableBeforeFee + methodFee
  const address = body.deliveryAddress.trim()

  const customerIdOf = sql`(select id from customers where phone = ${phone})`
  const now = nowIso()
  const lineRows = JSON.stringify(lines)

  for (let attempt = 1; attempt <= MAX_ORDER_ATTEMPTS; attempt++) {
    const orderNumber = generateOrderNumber()
    // The promo usage limit is enforced by the orders_discount_limit_insert trigger: counting the
    // orders that already used the code and inserting this one happen inside this transaction.
    const statements: [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]] = [
      // One D1 batch is one transaction: the customer, address, order, items, stock, ledger,
      // payment and the idempotency key are all written, or none is.
      db
        .insert(customers)
        .values({ id: crypto.randomUUID(), name: body.customerName.trim(), phone })
        .onConflictDoUpdate({ target: customers.phone, set: { name: body.customerName.trim(), updatedAt: nowIso() } }),
      // One address row per (customer, address, area); the first one is the default.
      db
        .insert(addresses)
        .values({
          id: crypto.randomUUID(),
          customerId: sql`${customerIdOf}`,
          label: "Delivery",
          addressLine1: address,
          deliveryZoneId: zone.id,
          isDefault: sql`case when exists (select 1 from addresses where customer_id = ${customerIdOf} and is_default = 1) then 0 else 1 end`,
        })
        .onConflictDoNothing(),
      db.insert(orders).values({
        id: orderId,
        orderNumber,
        channel: ctx.channel,
        customerId: sql`${customerIdOf}`,
        shippingAddressId: sql`(select id from addresses where customer_id = ${customerIdOf} and address_line1 = ${address} and delivery_zone_id = ${zone.id})`,
        deliveryZoneId: zone.id,
        discountId,
        customerName: body.customerName.trim(),
        customerPhone: phone,
        shippingAddressSnapshot: `${address}, ${zone.name}, ${zone.city}`,
        deliveryFee,
        discountAmount,
        paymentFee: methodFee,
        notes: body.notes?.trim() || null,
      }),
      db.insert(orderEvents).values({ id: crypto.randomUUID(), orderId, toStatus: "pending", actorUserId: ctx.actorUserId }),
      // The lines go in through one JSON parameter: D1 allows 100 bound parameters per statement.
      rawBatchItem(ctx.d1, sql`insert into order_items (id, order_id, variant_id, product_name, variant_title, unit_label, quantity, unit_price, unit_cost)
        select json_extract(value, '$.id'), json_extract(value, '$.orderId'), json_extract(value, '$.variantId'), json_extract(value, '$.productName'),
          json_extract(value, '$.variantTitle'), json_extract(value, '$.unitLabel'), json_extract(value, '$.quantity'), json_extract(value, '$.unitPrice'), json_extract(value, '$.unitCost')
        from json_each(${lineRows})`),
      // Stock is taken in the database, not from the value read above. variants.stock_quantity has
      // CHECK (>= 0 or continue_selling), so when another order took it first this fails and the whole batch rolls back.
      rawBatchItem(ctx.d1, sql`update variants set stock_quantity = stock_quantity - (select json_extract(j.value, '$.quantity') from json_each(${lineRows}) j where json_extract(j.value, '$.variantId') = variants.id), updated_at = ${now}
        where id in (select json_extract(value, '$.variantId') from json_each(${lineRows}))`),
      rawBatchItem(ctx.d1, sql`insert into stock_movements (id, variant_id, delta, reason, order_id, actor_user_id, created_at)
        select lower(hex(randomblob(16))), json_extract(value, '$.variantId'), -json_extract(value, '$.quantity'), 'order', ${orderId}, ${ctx.actorUserId}, ${now} from json_each(${lineRows})`),
      db.insert(payments).values({
        id: crypto.randomUUID(),
        orderId,
        provider: choice.method.code,
        transactionId: choice.transactionId,
        methodNameBn: choice.method.nameBn,
        methodNameEn: choice.method.nameEn,
        merchantNumberSnapshot: choice.method.merchantNumber,
        senderNumber: choice.senderNumber,
        amount: totalAmount,
      }),
      db.update(idempotencyKeys).set({ orderId }).where(eq(idempotencyKeys.key, ctx.idempotencyKey)),
    ]
    try {
      await db.batch(statements)
      return {
        id: orderId,
        orderNumber,
        subtotalAmount,
        deliveryFee,
        discountAmount,
        paymentFee: methodFee,
        totalAmount,
        payment: { method: choice.method.code, status: "pending" },
      }
    } catch (error) {
      // Another order took this TrxID between the early check and the insert: the unique index aborted the batch.
      if (choice.transactionId && (await isTransactionTaken(db, choice.method.code, choice.transactionId))) throw duplicateTransaction()
      const reason = await diagnoseOrderFailure(db, lines, discountId, orderNumber)
      if (reason === "stock") throw new ConflictError("Some items just sold out. Please review your cart.", "OUT_OF_STOCK")
      if (reason === "discount") throw new ConflictError("This promo code has just been used up.")
      if (reason === "order_number" && attempt < MAX_ORDER_ATTEMPTS) continue
      if (reason === "order_number") throw new ConflictError("Could not allocate an order number. Please try again.")
      throw error
    }
  }
  throw new ConflictError("Could not place the order. Please try again.")
}
