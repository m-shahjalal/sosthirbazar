import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { eq, sql } from "drizzle-orm"

import { createDb } from "../../database/client"
import { customers, returnDispositions } from "../../database/schema"
import { AppError, BadRequestError } from "../../lib/app-errors"
import { idempotencyKeyPattern } from "../../lib/idempotency"
import { fromPaisa, takaAmount, toPaisa } from "../../lib/money"
import { adminOrderSchema, readAdminOrder } from "../../lib/order-detail"
import { editOrderLines } from "../../lib/order-edit"
import { recordReturn } from "../../lib/order-return"
import { placeOrder } from "../../lib/place-order"
import { computeProfit, type ProfitLine } from "../../lib/profit"
import { dhakaDayOf } from "../../lib/time"
import type { AppEnv } from "../../lib/types"

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const quantity = z.number().int().min(1).max(100)

const createPhoneOrderRoute = createRoute({
  method: "post",
  path: "/orders",
  tags: ["Admin"],
  request: {
    headers: z.object({ "idempotency-key": z.string().optional().openapi({ description: "Required, one per attempt (16 to 64 letters, digits, - or _)." }) }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            customer: z.union([z.strictObject({ id: z.string() }), z.strictObject({ name: z.string().trim().min(2).max(120), phone: z.string().min(10).max(30) })]),
            deliveryZoneId: z.string(),
            deliveryAddress: z.string().trim().min(5),
            items: z.array(z.strictObject({ variantId: z.string(), quantity })).min(1).max(100),
            discountCode: z.string().trim().min(1).max(40).optional(),
            payment: z.object({ method: z.string().min(1).max(32), senderNumber: z.string().max(30).optional(), transactionId: z.string().max(60).optional() }).optional(),
            notes: z.string().trim().max(1000).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "Replay of the same Idempotency-Key and body: the original order", content: { "application/json": { schema: z.object({ id: z.string(), orderNumber: z.string(), totalAmount: z.number() }) } } },
    201: { description: "Phone order created (channel phone, the staff member is on the first event)", content: { "application/json": { schema: z.object({ id: z.string(), orderNumber: z.string(), totalAmount: z.number() }) } } },
    400: { description: "Invalid customer, zone, item, promo or payment", content: { "application/json": { schema: errorSchema } } },
    403: { description: "The customer is blocked", content: { "application/json": { schema: errorSchema } } },
    409: { description: "Out of stock, promo used up, duplicate TrxID, key reused or in progress", content: { "application/json": { schema: errorSchema } } },
  },
})

const editLinesRoute = createRoute({
  method: "patch",
  path: "/orders/{id}/items",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            items: z.array(z.strictObject({ variantId: z.string(), quantity: z.number().int().min(0).max(100) })).min(1).max(100),
            removePromo: z.boolean().optional().openapi({ description: "Confirms dropping a promo code the edited order no longer qualifies for" }),
            note: z.string().trim().max(500).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "The updated order", content: { "application/json": { schema: z.object({ order: adminOrderSchema, promoRemoved: z.boolean() }) } } },
    409: { description: "Not pending, stock short, PROMO_INVALID (a warning, nothing saved), PAYMENT_ALREADY_PAID or ORDER_CHANGED", content: { "application/json": { schema: errorSchema.extend({ reason: z.string().optional(), minOrderAmount: z.number().optional(), discountAmount: z.number().optional() }) } } },
  },
})

const returnRoute = createRoute({
  method: "post",
  path: "/orders/{id}/returns",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            note: z.string().trim().max(500).optional(),
            items: z.array(z.strictObject({ orderItemId: z.string(), quantity: z.number().int().min(1).max(100), disposition: z.enum(returnDispositions) })).min(1).max(100),
            refundAmount: takaAmount.optional().openapi({ description: "Taka. Overrides the suggested refund; needs refundOverrideReason" }),
            refundOverrideReason: z.string().trim().max(500).optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: "Return recorded", content: { "application/json": { schema: z.object({ returnId: z.string(), refundAmount: z.number(), suggestedRefund: z.number(), wholeOrder: z.boolean() }) } } },
    400: { description: "Invalid lines, or an override without a reason or above what is paid", content: { "application/json": { schema: errorSchema } } },
    409: { description: "Not delivered, or more than was sold and not yet returned", content: { "application/json": { schema: errorSchema } } },
  },
})

const profitRowSchema = z.object({ key: z.string(), label: z.string(), orders: z.number(), revenue: z.number(), cost: z.number(), profit: z.number(), marginPercent: z.number() })

const profitRoute = createRoute({
  method: "get",
  path: "/analytics/profit",
  tags: ["Admin"],
  request: {
    query: z.object({
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      groupBy: z.enum(["day", "product", "category"]).default("day"),
    }),
  },
  responses: {
    200: {
      description: "Gross profit of delivered orders placed on Dhaka days from..to, in taka",
      content: {
        "application/json": {
          schema: z.object({
            from: z.string(),
            to: z.string(),
            groupBy: z.string(),
            totals: z.object({ revenue: z.number(), cost: z.number(), profit: z.number(), marginPercent: z.number(), orders: z.number(), unknownCostOrders: z.number() }),
            rows: z.array(profitRowSchema),
          }),
        },
      },
    },
  },
})

const toTaka = (paisa: number) => fromPaisa(paisa)

/** Phone orders, line edits, returns and the gross profit report (permissions: orders need `order.write`, the report `report.read`). */
export const ordersModule = new OpenAPIHono<AppEnv>()
  .openapi(createPhoneOrderRoute, async (c) => {
    const db = createDb(c.env.DB)
    const body = c.req.valid("json")
    const key = c.req.header("idempotency-key")
    if (!key || !idempotencyKeyPattern.test(key)) throw new BadRequestError("Send an Idempotency-Key header (16 to 64 letters, digits, - or _), one per attempt.", "IDEMPOTENCY_KEY_REQUIRED")

    let name: string
    let phone: string
    if ("id" in body.customer) {
      const existing = await db.select({ name: customers.name, phone: customers.phone }).from(customers).where(eq(customers.id, body.customer.id)).get()
      if (!existing) throw new BadRequestError("Customer not found", "CUSTOMER_NOT_FOUND")
      name = existing.name
      phone = existing.phone
    } else {
      name = body.customer.name
      phone = body.customer.phone
    }
    // The admin sets no price and no delivery fee: lines take the variant price, the fee comes from the zone. Same rules as the storefront.
    const { replayed, order } = await placeOrder(
      { d1: c.env.DB, channel: "phone", actorUserId: c.get("authUser")?.id ?? null, idempotencyKey: key },
      { customerName: name, customerPhone: phone, discountCode: body.discountCode, deliveryZoneId: body.deliveryZoneId, deliveryAddress: body.deliveryAddress, notes: body.notes, payment: body.payment, items: body.items },
    )
    return c.json({ id: order.id, orderNumber: order.orderNumber, totalAmount: toTaka(order.totalAmount) }, replayed ? 200 : 201)
  })
  .openapi(editLinesRoute, async (c) => {
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    const { promoRemoved } = await editOrderLines(c.env.DB, { orderId: id, items: body.items, removePromo: body.removePromo === true, note: body.note ?? null, actorUserId: c.get("authUser")?.id ?? null })
    return c.json({ order: await readAdminOrder(createDb(c.env.DB), id), promoRemoved }, 200)
  })
  .openapi(returnRoute, async (c) => {
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await recordReturn(c.env.DB, {
      orderId: id,
      note: body.note ?? null,
      items: body.items,
      refundAmount: body.refundAmount === undefined ? undefined : toPaisa(body.refundAmount),
      refundOverrideReason: body.refundOverrideReason ?? null,
      actorUserId: c.get("authUser")?.id ?? null,
    })
    return c.json({ returnId: result.returnId, refundAmount: toTaka(result.refundAmount), suggestedRefund: toTaka(result.suggestedRefund), wholeOrder: result.wholeOrder }, 201)
  })
  .openapi(profitRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { from, to, groupBy } = c.req.valid("query")
    if (from > to) throw new BadRequestError("The start date is after the end date", "BAD_RANGE")
    if (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 366 * 86_400_000) throw new BadRequestError("Choose at most one year", "RANGE_TOO_LONG")
    if (Number.isNaN(Date.parse(`${from}T00:00:00Z`)) || Number.isNaN(Date.parse(`${to}T00:00:00Z`))) throw new AppError("Invalid date", 400, "BAD_DATE")

    const day = dhakaDayOf("o.placed_at")
    const lines = await db.all<ProfitLine & { discount: number }>(sql`
      select oi.id as id, oi.order_id as orderId, oi.quantity as quantity, oi.unit_price as unitPrice, oi.unit_cost as unitCost,
        oi.product_name as productName, p.id as productId, cat.id as categoryId, cat.name as categoryName, o.discount_amount as discount, ${sql.raw(day)} as day,
        coalesce((select sum(ri.quantity) from order_return_items ri where ri.order_item_id = oi.id and ri.disposition = 'restock'), 0) as restocked,
        coalesce((select sum(ri.quantity) from order_return_items ri where ri.order_item_id = oi.id and ri.disposition = 'damaged'), 0) as damaged
      from order_items oi
      join orders o on o.id = oi.order_id
      left join variants v on v.id = oi.variant_id
      left join products p on p.id = v.product_id
      left join categories cat on cat.id = p.category_id
      where o.order_status = 'delivered' and ${sql.raw(day)} between ${from} and ${to}`)
    const discountByOrder = new Map(lines.map((line) => [line.orderId, line.discount]))
    const report = computeProfit(lines, discountByOrder, groupBy)
    const margin = (revenue: number, profit: number) => (revenue > 0 ? Math.round((profit / revenue) * 10000) / 100 : 0)
    return c.json(
      {
        from,
        to,
        groupBy,
        totals: { ...report.totals, revenue: toTaka(report.totals.revenue), cost: toTaka(report.totals.cost), profit: toTaka(report.totals.profit) },
        rows: report.rows.map((row) => ({ ...row, revenue: toTaka(row.revenue), cost: toTaka(row.cost), profit: toTaka(row.profit), marginPercent: margin(row.revenue, row.profit) })),
      },
      200,
    )
  })
