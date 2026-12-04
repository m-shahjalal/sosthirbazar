import { OpenAPIHono } from "@hono/zod-openapi"
import { and, asc, count, desc, eq, sql } from "drizzle-orm"
import { getCookie, setCookie } from "hono/cookie"

import { createDb } from "../../database/client"
import { addresses, customers, deliveryZones, orders } from "../../database/schema"
import { BadRequestError, NotFoundError } from "../../lib/app-errors"
import { anyOf, csv, offsetOf, orderFrom, search, toCounts, whereExcept } from "../../lib/list"
import { normalizePhone } from "../../lib/phone"
import { nowIso } from "../../lib/time"
import type { AppEnv } from "../../lib/types"
import { loginEnabled, requireCustomer, sameOrigin } from "../../middleware/customer"
import { orderTotalSql, paymentStatusSql } from "../admin/payments/ledger"
import { readStorefrontOrder } from "../storefront/orders/order-view"
import { clearSession, cookieOptions } from "./cookies"
import { CUSTOMER_COOKIE, destroyCustomerSession, otpPolicy, readCustomerSession, sendOtp, verifyOtp } from "./customer-auth"
import { addressesRoute, logoutRoute, meRoute, orderRoute, ordersRoute, patchMeRoute, sendRoute, sessionRoute, verifyRoute } from "./schema"
import { fromPaisa } from "../../lib/money"

const itemCountSql = sql<number>`(select count(*) from order_items oi where oi.order_id = orders.id)`

/**
 * Storefront customer account (spec 005). Sessions are the `bagdad_customer` cookie and `customer_sessions`; nothing
 * here reads the Better Auth admin session, and nothing in /admin reads this cookie.
 */
export const accountModule = new OpenAPIHono<AppEnv>()

accountModule.use("/account/*", sameOrigin)

accountModule.use("/account/otp/*", loginEnabled)

for (const path of ["/account/me", "/account/orders", "/account/orders/*", "/account/addresses"]) accountModule.use(path, requireCustomer)

accountModule
  .openapi(sendRoute, async (c) => {
    const body = c.req.valid("json")
    const phone = normalizePhone(body.phone)
    if (!phone) throw new BadRequestError("Enter a valid Bangladeshi mobile number, like 01712345678")
    const result = await sendOtp(c.env, createDb(c.env.DB), c.req.raw.headers, phone, body.lang)
    return c.json({ sent: true as const, ...result }, 200)
  })
  .openapi(verifyRoute, async (c) => {
    const body = c.req.valid("json")
    const phone = normalizePhone(body.phone)
    if (!phone) throw new BadRequestError("Enter a valid Bangladeshi mobile number, like 01712345678")
    const { customer, token } = await verifyOtp(c.env, createDb(c.env.DB), c.req.raw.headers, phone, body.code)
    setCookie(c, CUSTOMER_COOKIE, token, { ...cookieOptions(c.env), maxAge: otpPolicy.sessionSeconds })
    return c.json({ customer }, 200)
  })
  .openapi(meRoute, async (c) => c.json({ customer: c.get("customer") }, 200))
  .openapi(sessionRoute, async (c) => c.json({ customer: await readCustomerSession(createDb(c.env.DB), getCookie(c, CUSTOMER_COOKIE)) }, 200))
  .openapi(patchMeRoute, async (c) => {
    const me = c.get("customer")
    const { name } = c.req.valid("json")
    const db = createDb(c.env.DB)
    await db.update(customers).set({ name, updatedAt: nowIso() }).where(eq(customers.id, me.id))
    return c.json({ customer: { ...me, name } }, 200)
  })
  .openapi(logoutRoute, async (c) => {
    await destroyCustomerSession(createDb(c.env.DB), getCookie(c, CUSTOMER_COOKIE))
    clearSession(c)
    return c.json({ ok: true as const }, 200)
  })
  .openapi(ordersRoute, async (c) => {
    const db = createDb(c.env.DB)
    const me = c.get("customer")
    const query = c.req.valid("query")
    const mine = eq(orders.customerId, me.id)
    const conditions = { q: search(query.q, [orders.orderNumber]), status: anyOf(orders.orderStatus, csv(query.status)) }
    const where = (skip?: keyof typeof conditions) => and(mine, whereExcept(conditions, skip))
    const [rows, [matching], [everything], status] = await Promise.all([
      db
        .select({
          orderNumber: orders.orderNumber,
          orderStatus: orders.orderStatus,
          paymentStatus: paymentStatusSql.as("payment_status"),
          totalAmount: orderTotalSql.mapWith(Number).as("total_amount"),
          placedAt: orders.placedAt,
          itemCount: itemCountSql,
        })
        .from(orders)
        .where(where())
        .orderBy(...orderFrom(query.sort, { placedAt: orders.placedAt, amount: orderTotalSql }, [desc(orders.placedAt)]))
        .limit(query.pageSize)
        .offset(offsetOf(query.page, query.pageSize)),
      db.select({ count: count() }).from(orders).where(where()),
      db.select({ count: count() }).from(orders).where(mine),
      db.select({ value: orders.orderStatus, count: count() }).from(orders).where(where("status")).groupBy(orders.orderStatus),
    ])
    return c.json(
      { rows: rows.map((row) => ({ ...row, totalAmount: fromPaisa(row.totalAmount) })), total: matching?.count ?? 0, all: everything?.count ?? 0, facets: { status: toCounts(status) } },
      200,
    )
  })
  .openapi(orderRoute, async (c) => {
    const { orderNumber } = c.req.valid("param")
    const order = await readStorefrontOrder(createDb(c.env.DB), and(eq(orders.orderNumber, orderNumber), eq(orders.customerId, c.get("customer").id)))
    if (!order) throw new NotFoundError("Order not found")
    return c.json(order, 200)
  })
  .openapi(addressesRoute, async (c) => {
    const rows = await createDb(c.env.DB)
      .select({
        id: addresses.id,
        label: addresses.label,
        addressLine1: addresses.addressLine1,
        addressLine2: addresses.addressLine2,
        postalCode: addresses.postalCode,
        isDefault: addresses.isDefault,
        zoneId: deliveryZones.id,
        zoneName: deliveryZones.name,
        city: deliveryZones.city,
      })
      .from(addresses)
      .innerJoin(deliveryZones, eq(deliveryZones.id, addresses.deliveryZoneId))
      .where(eq(addresses.customerId, c.get("customer").id))
      .orderBy(sql`${addresses.isDefault} desc`, asc(addresses.createdAt))
    return c.json({ addresses: rows }, 200)
  })
