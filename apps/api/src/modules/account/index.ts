import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { and, asc, count, desc, eq, sql } from "drizzle-orm"
import type { Context } from "hono"
import { deleteCookie, getCookie, setCookie } from "hono/cookie"

import { createDb } from "../../database/client"
import { addresses, customers, deliveryZones, orders } from "../../database/schema"
import { BadRequestError, NotFoundError } from "../../lib/app-errors"
import { CUSTOMER_COOKIE, destroyCustomerSession, otpPolicy, readCustomerSession, sendOtp, verifyOtp } from "../../lib/customer-auth"
import { anyOf, csv, facetCountsSchema, facetParam, listParams, offsetOf, orderFrom, search, toCounts, whereExcept } from "../../lib/list"
import { fromPaisa } from "../../lib/money"
import { orderTotalSql, paymentStatusSql } from "../../lib/payments"
import { normalizePhone } from "../../lib/phone"
import { readStorefrontOrder, storefrontOrderSchema } from "../../lib/storefront-order"
import { nowIso } from "../../lib/time"
import type { AppEnv } from "../../lib/types"
import { loginEnabled, requireCustomer, sameOrigin } from "../../middleware/customer"

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const customerSchema = z.object({ id: z.string(), name: z.string(), phone: z.string(), email: z.string().nullable() })
const phoneField = z.string().trim().min(5).max(30).openapi({ example: "01712345678" })

function cookieOptions(env: AppEnv["Bindings"]) {
  const secure = (env.BETTER_AUTH_URL ?? "http://localhost:4000").startsWith("https://")
  return { httpOnly: true, sameSite: "Lax" as const, secure, path: "/", ...(env.AUTH_COOKIE_DOMAIN ? { domain: env.AUTH_COOKIE_DOMAIN } : {}) }
}

const sendRoute = createRoute({
  method: "post",
  path: "/account/otp/send",
  tags: ["Account"],
  request: { body: { content: { "application/json": { schema: z.object({ phone: phoneField, lang: z.enum(["bn", "en"]).default("bn") }) } } } },
  responses: {
    200: { description: "A code was sent", content: { "application/json": { schema: z.object({ sent: z.literal(true), expiresInSeconds: z.number(), resendInSeconds: z.number() }) } } },
    400: { description: "Invalid phone number", content: { "application/json": { schema: errorSchema } } },
    403: { description: "This number cannot sign in (blocked customer)", content: { "application/json": { schema: errorSchema } } },
    429: { description: "RATE_LIMITED, OTP_COOLDOWN or OTP_LOCKED. Retry-After says how long to wait.", content: { "application/json": { schema: errorSchema } } },
    502: { description: "SMS_FAILED: the provider did not accept the message", content: { "application/json": { schema: errorSchema } } },
  },
})

const verifyRoute = createRoute({
  method: "post",
  path: "/account/otp/verify",
  tags: ["Account"],
  request: { body: { content: { "application/json": { schema: z.object({ phone: phoneField, code: z.string().trim().min(1).max(20) }) } } } },
  responses: {
    200: { description: "Signed in; the session cookie is set", content: { "application/json": { schema: z.object({ customer: customerSchema }) } } },
    400: { description: "OTP_INVALID (with attemptsLeft) or OTP_EXPIRED", content: { "application/json": { schema: errorSchema } } },
    403: { description: "Blocked customer", content: { "application/json": { schema: errorSchema } } },
    429: { description: "OTP_LOCKED or RATE_LIMITED", content: { "application/json": { schema: errorSchema } } },
  },
})

const meRoute = createRoute({
  method: "get",
  path: "/account/me",
  tags: ["Account"],
  responses: {
    200: { description: "The signed-in customer", content: { "application/json": { schema: z.object({ customer: customerSchema }) } } },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})

const sessionRoute = createRoute({
  method: "get",
  path: "/account/session",
  tags: ["Account"],
  responses: {
    200: { description: "The signed-in customer, or null for a visitor (never 401, so the storefront probe leaves no console error)", content: { "application/json": { schema: z.object({ customer: customerSchema.nullable() }) } } },
  },
})

const patchMeRoute = createRoute({
  method: "patch",
  path: "/account/me",
  tags: ["Account"],
  request: { body: { content: { "application/json": { schema: z.object({ name: z.string().trim().min(2).max(120) }) } } } },
  responses: {
    200: { description: "The updated customer", content: { "application/json": { schema: z.object({ customer: customerSchema }) } } },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})

const logoutRoute = createRoute({
  method: "post",
  path: "/account/logout",
  tags: ["Account"],
  responses: { 200: { description: "Signed out (also when there was no session)", content: { "application/json": { schema: z.object({ ok: z.literal(true) }) } } } },
})

const ordersRoute = createRoute({
  method: "get",
  path: "/account/orders",
  tags: ["Account"],
  request: { query: z.object({ ...listParams, status: facetParam("Order statuses, comma separated") }) },
  responses: {
    200: {
      description: "One page of the customer's orders, newest first unless sorted by placedAt or amount",
      content: {
        "application/json": {
          schema: z.object({
            rows: z.array(z.object({ orderNumber: z.string(), orderStatus: z.string(), paymentStatus: z.string(), totalAmount: z.number(), placedAt: z.string(), itemCount: z.number() })),
            total: z.number(),
            all: z.number(),
            facets: facetCountsSchema,
          }),
        },
      },
    },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})

const orderRoute = createRoute({
  method: "get",
  path: "/account/orders/{orderNumber}",
  tags: ["Account"],
  request: { params: z.object({ orderNumber: z.string().max(40) }) },
  responses: {
    200: { description: "One of the customer's orders", content: { "application/json": { schema: storefrontOrderSchema } } },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
    404: { description: "Not found, or the order belongs to someone else", content: { "application/json": { schema: errorSchema } } },
  },
})

const addressesRoute = createRoute({
  method: "get",
  path: "/account/addresses",
  tags: ["Account"],
  responses: {
    200: {
      description: "The customer's saved addresses (created by their orders), default first",
      content: {
        "application/json": {
          schema: z.object({
            addresses: z.array(
              z.object({ id: z.string(), label: z.string(), addressLine1: z.string(), addressLine2: z.string().nullable(), postalCode: z.string().nullable(), isDefault: z.boolean(), zoneId: z.string(), zoneName: z.string(), city: z.string() }),
            ),
          }),
        },
      },
    },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})

const itemCountSql = sql<number>`(select count(*) from order_items oi where oi.order_id = orders.id)`

function clearSession(c: Context<AppEnv>) {
  const { path, domain } = { ...cookieOptions(c.env) }
  deleteCookie(c, CUSTOMER_COOKIE, { path, ...(domain ? { domain } : {}) })
}

/**
 * Storefront customer account (spec 005). Sessions are the `sosthirbazar_customer` cookie and `customer_sessions`; nothing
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
