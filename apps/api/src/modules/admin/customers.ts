import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { asc, count, desc, eq, sql } from "drizzle-orm"

import { createDb } from "../../database/client"
import { addresses, customers, customerSessions, customerStatuses, deliveryZones, orders } from "../../database/schema"
import { ConflictError, NotFoundError } from "../../lib/app-errors"
import { customerLastOrderSql, customerOrderCountSql, customerSpendSql } from "../../lib/customers"
import { anyOf, csv, facetCountsSchema, facetParam, listParams, offsetOf, orderFrom, search, toCounts, whereExcept } from "../../lib/list"
import { fromPaisa } from "../../lib/money"
import { orderTotalSql, paymentStatusSql } from "../../lib/payments"
import { phonePrefix } from "../../lib/phone"
import type { AppEnv } from "../../lib/types"
import { nowIso } from "../../lib/time"

const customerRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  status: z.enum(customerStatuses),
  orderCount: z.number(),
  /** Taka, net of cancelled and refunded orders and of returned lines. */
  totalSpend: z.number(),
  lastOrderAt: z.string().nullable(),
  createdAt: z.string(),
})

const statsSchema = z.object({ orderCount: z.number(), totalSpend: z.number(), lastOrderAt: z.string().nullable() })

const listCustomersRoute = createRoute({
  method: "get",
  path: "/customers",
  tags: ["Admin"],
  request: {
    query: z.object({
      ...listParams,
      status: facetParam("Customer statuses (active, blocked), comma separated"),
      hasOrders: facetParam("1 for customers with orders, 0 for those without"),
    }),
  },
  responses: {
    200: {
      description: "One page of customers; sort by name, orders, spend, lastOrder or createdAt",
      content: { "application/json": { schema: z.object({ rows: z.array(customerRowSchema), total: z.number(), all: z.number(), facets: facetCountsSchema }) } },
    },
  },
})

const getCustomerRoute = createRoute({
  method: "get",
  path: "/customers/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: {
      description: "A customer with addresses and order statistics",
      content: {
        "application/json": {
          schema: z.object({
            customer: customerRowSchema.omit({ orderCount: true, totalSpend: true, lastOrderAt: true }),
            addresses: z.array(
              z.object({ id: z.string(), label: z.string(), addressLine1: z.string(), addressLine2: z.string().nullable(), postalCode: z.string().nullable(), isDefault: z.boolean(), zoneId: z.string(), zoneName: z.string(), city: z.string() }),
            ),
            stats: statsSchema,
            /** Storefront account (spec 005): the customer proved the phone with an SMS code at least once. */
            account: z.object({ hasAccount: z.boolean(), createdAt: z.string().nullable() }),
          }),
        },
      },
    },
    404: { description: "Customer not found", content: { "application/json": { schema: z.object({ error: z.string() }) } } },
  },
})

const customerOrdersRoute = createRoute({
  method: "get",
  path: "/customers/{id}/orders",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }), query: z.object({ ...listParams }) },
  responses: {
    200: {
      description: "One page of the customer's orders, newest first unless sorted by placedAt or amount",
      content: {
        "application/json": {
          schema: z.object({
            orders: z.array(
              z.object({ id: z.string(), orderNumber: z.string(), channel: z.string(), orderStatus: z.string(), paymentStatus: z.string(), totalAmount: z.number(), placedAt: z.string(), itemCount: z.number() }),
            ),
            total: z.number(),
          }),
        },
      },
    },
  },
})

const updateCustomerRoute = createRoute({
  method: "patch",
  path: "/customers/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            status: z.enum(customerStatuses).optional(),
            name: z.string().trim().min(2).max(120).optional(),
            email: z.union([z.literal(""), z.string().trim().email().max(200)]).nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "The updated customer", content: { "application/json": { schema: z.object({ id: z.string(), status: z.enum(customerStatuses), name: z.string(), email: z.string().nullable() }) } } },
    404: { description: "Customer not found", content: { "application/json": { schema: z.object({ error: z.string() }) } } },
  },
})

const figures = { orderCount: customerOrderCountSql.mapWith(Number), totalSpend: customerSpendSql.mapWith(Number), lastOrderAt: customerLastOrderSql }
const hasOrdersSql = sql`case when ${customerOrderCountSql} > 0 then '1' else '0' end`

/** Customers (permission `order`: read to list and open, write to block or edit). */
export const customersModule = new OpenAPIHono<AppEnv>()
  .openapi(listCustomersRoute, async (c) => {
    const db = createDb(c.env.DB)
    const query = c.req.valid("query")
    const phone = query.q ? phonePrefix(query.q) : null
    const text = search(query.q, [customers.name, customers.email])
    const conditions = {
      q: phone ? sql`(${text} or ${customers.phone} like ${`${phone.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`} escape '\\')` : text,
      status: anyOf(customers.status, csv(query.status)),
      hasOrders: anyOf(hasOrdersSql, csv(query.hasOrders)),
    }
    const counted = (column: typeof customers.status | ReturnType<typeof sql>, skip: keyof typeof conditions) =>
      db.select({ value: sql<string>`${column}`, count: count() }).from(customers).where(whereExcept(conditions, skip)).groupBy(column)

    const [rows, [matching], [everything], status, hasOrders] = await Promise.all([
      db
        .select({ id: customers.id, name: customers.name, phone: customers.phone, email: customers.email, status: customers.status, createdAt: customers.createdAt, ...figures })
        .from(customers)
        .where(whereExcept(conditions))
        .orderBy(...orderFrom(query.sort, { name: customers.name, orders: customerOrderCountSql, spend: customerSpendSql, lastOrder: customerLastOrderSql, createdAt: customers.createdAt }, [desc(customers.createdAt), asc(customers.id)]))
        .limit(query.pageSize)
        .offset(offsetOf(query.page, query.pageSize)),
      db.select({ count: count() }).from(customers).where(whereExcept(conditions)),
      db.select({ count: count() }).from(customers),
      counted(customers.status, "status"),
      counted(hasOrdersSql, "hasOrders"),
    ])
    return c.json(
      {
        rows: rows.map((row) => ({ ...row, totalSpend: fromPaisa(row.totalSpend) })),
        total: matching?.count ?? 0,
        all: everything?.count ?? 0,
        facets: { status: toCounts(status), hasOrders: toCounts(hasOrders) },
      },
      200,
    )
  })
  .openapi(getCustomerRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const row = await db
      .select({ id: customers.id, name: customers.name, phone: customers.phone, email: customers.email, status: customers.status, createdAt: customers.createdAt, accountCreatedAt: customers.accountCreatedAt, ...figures })
      .from(customers)
      .where(eq(customers.id, id))
      .get()
    if (!row) throw new NotFoundError("Customer not found")
    const addressRows = await db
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
      .where(eq(addresses.customerId, id))
      .orderBy(sql`${addresses.isDefault} desc`, addresses.createdAt)
    const { orderCount, totalSpend, lastOrderAt, accountCreatedAt, ...customer } = row
    return c.json(
      { customer, addresses: addressRows, stats: { orderCount, totalSpend: fromPaisa(totalSpend), lastOrderAt }, account: { hasAccount: accountCreatedAt !== null, createdAt: accountCreatedAt } },
      200,
    )
  })
  .openapi(customerOrdersRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const query = c.req.valid("query")
    const mine = eq(orders.customerId, id)
    const itemCount = sql<number>`(select count(*) from order_items oi where oi.order_id = orders.id)`
    const [rows, [matching]] = await Promise.all([
      db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          channel: orders.channel,
          orderStatus: orders.orderStatus,
          paymentStatus: paymentStatusSql.as("payment_status"),
          totalAmount: orderTotalSql.mapWith(Number).as("total_amount"),
          placedAt: orders.placedAt,
          itemCount,
        })
        .from(orders)
        .where(mine)
        .orderBy(...orderFrom(query.sort, { placedAt: orders.placedAt, amount: orderTotalSql }, [desc(orders.placedAt)]))
        .limit(query.pageSize)
        .offset(offsetOf(query.page, query.pageSize)),
      db.select({ count: count() }).from(orders).where(mine),
    ])
    return c.json({ orders: rows.map((row) => ({ ...row, totalAmount: fromPaisa(row.totalAmount) })), total: matching?.count ?? 0 }, 200)
  })
  .openapi(updateCustomerRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    const email = body.email === undefined ? undefined : body.email?.trim() || null
    let updated
    try {
      updated = await db
        .update(customers)
        .set({ status: body.status, name: body.name, email, updatedAt: nowIso() })
        .where(eq(customers.id, id))
        .returning({ id: customers.id, status: customers.status, name: customers.name, email: customers.email })
        .get()
    } catch (error) {
      if (/UNIQUE constraint failed/.test(String(error) + String((error as { cause?: unknown }).cause ?? ""))) throw new ConflictError("Another customer already uses this email", "EMAIL_TAKEN")
      throw error
    }
    if (!updated) throw new NotFoundError("Customer not found")
    // A blocked customer is signed out everywhere (the storefront guard also refuses blocked customers).
    if (updated.status === "blocked") await db.delete(customerSessions).where(eq(customerSessions.customerId, id))
    return c.json(updated, 200)
  })
