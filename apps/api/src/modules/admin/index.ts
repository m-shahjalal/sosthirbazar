import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"

import type { Context } from "hono"
import { and, asc, count, desc, eq, inArray, isNull, ne, type SQL, sql, sum } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import { createDb, type Db } from "../../database/client"
import {
  categories,
  deliveryZones,
  discounts,
  discountStatuses,
  type EffectiveDiscountStatus,
  orderEvents,
  orderItems,
  orders,
  user,
  type OrderStatus,
  payments,
  products,
  stockMovements,
  storefrontProducts,
  variants,
} from "../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-errors"
import { readAdminOrder, adminOrderSchema } from "../../lib/order-detail"
import { allowedTransitions, restocks } from "../../lib/order-status"
import { discountUsageSql, effectiveDiscountStatus } from "../../lib/discounts"
import {
  anyOf,
  csv,
  facetCountsSchema,
  facetParam,
  listParams,
  offsetOf,
  orderFrom,
  searchOrders,
  searchProducts,
  toCounts,
  whereExcept,
} from "../../lib/list"
import { fromPaisa, fromPaisaOrNull, takaAmount, takaPositive, toPaisa, toPaisaOrNull } from "../../lib/money"
import {
  homepageSchema,
  readHomepage,
  readStoreProfile,
  readTracking,
  saveHomepage,
  saveStoreProfile,
  saveTracking,
  storeProfileSchema,
  trackingSchema,
} from "../../lib/settings"
import {
  listPayments,
  orderMoney,
  orderTotalSql,
  hasPendingManualChargeSql,
  paymentStatusSql,
  refundOnRefund,
  settleOnDelivery,
} from "../../lib/payments"
import { slugSchema } from "../../lib/slug"
import { dhakaDate, dhakaDayOf, nowIso } from "../../lib/time"
import type { AppEnv } from "../../lib/types"
import { catalogModule } from "./catalog"
import { variantLevelSql } from "../../lib/variants"
import { inventoryModule } from "./inventory"
import { menusModule } from "./menus"
import { storefrontAdminModule } from "./storefront"
import { customersModule } from "./customers"
import { ordersModule } from "./orders"
import { paymentsModule } from "./payments"
import { productsModule } from "./products"

const listAdminOrdersRoute = createRoute({
  method: "get",
  path: "/orders",
  tags: ["Admin"],
  request: {
    query: z.object({
      ...listParams,
      status: facetParam("Order statuses, comma separated"),
      payment: facetParam("Payment statuses, comma separated"),
      awaitingPayment: facetParam("1 for orders with a manual payment waiting for verification, 0 for the others"),
    }),
  },
  responses: {
    200: {
      description: "One page of orders, newest first unless sorted by placedAt or amount",
      content: {
        "application/json": {
          schema: z.object({
            orders: z.array(
              z.object({
                id: z.string(),
                orderNumber: z.string(),
                channel: z.string(),
                customerName: z.string(),
                customerPhone: z.string(),
                shippingAddress: z.string().nullable(),
                orderStatus: z.string(),
                paymentStatus: z.string(),
                totalAmount: z.number(),
                placedAt: z.string(),
                itemCount: z.number(),
                /** The pending manual payment, when there is one (oldest first on the dashboard card). */
                awaitingPayment: z
                  .object({ methodNameBn: z.string().nullable(), methodNameEn: z.string().nullable(), transactionId: z.string().nullable(), amount: z.number(), createdAt: z.string() })
                  .nullable(),
                allowedTransitions: z.array(z.string()),
              })
            ),
            total: z.number(),
            all: z.number(),
            facets: facetCountsSchema,
          }),
        },
      },
    },
  },
})

const updateOrderStatusRoute = createRoute({
  method: "patch",
  path: "/orders/{id}/status",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            orderStatus: z.enum([
              "pending",
              "confirmed",
              "processing",
              "out_for_delivery",
              "delivered",
              "cancelled",
              "refunded",
            ]),
            note: z.string().trim().max(500).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Order status updated",
      content: {
        "application/json": {
          schema: z.object({ id: z.string(), orderStatus: z.string(), allowedTransitions: z.array(z.string()) }),
        },
      },
    },
    409: {
      description: "Not a valid transition from the order's current status, or PAYMENT_UNVERIFIED: a manual payment is waiting for verification, PAYMENT_FAILED: it failed and the order needs cash on delivery or a cancel",
      content: {
        "application/json": {
          schema: z.object({ error: z.string(), code: z.enum(["INVALID_TRANSITION", "PAYMENT_UNVERIFIED", "PAYMENT_FAILED"]), allowed: z.array(z.string()) }),
        },
      },
    },
  },
})

const getAdminOrderRoute = createRoute({
  method: "get",
  path: "/orders/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: {
      description: "Full order detail including line items, returns and the edit history",
      content: { "application/json": { schema: z.object({ order: adminOrderSchema }) } },
    },
    404: {
      description: "Order not found",
      content: {
        "application/json": { schema: z.object({ error: z.string() }) },
      },
    },
  },
})

const createAdminCategoryRoute = createRoute({
  method: "post",
  path: "/categories",
  tags: ["Admin"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            name: z.string().min(1),
            slug: slugSchema,
            parentId: z.string().nullable().optional(),
            description: z.string().nullable().optional(),
            coverImage: z.string().nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      description: "Category created",
      content: {
        "application/json": {
          schema: z.object({ id: z.string(), ok: z.boolean() }),
        },
      },
    },
    400: {
      description: "Validation error",
      content: {
        "application/json": { schema: z.object({ error: z.string() }) },
      },
    },
  },
})

type DiscountStatus = EffectiveDiscountStatus

/** Name or code contains the term (discounts are few; instr needs no LIKE escaping). */
function searchDiscounts(q: string | undefined): SQL | undefined {
  const needle = q?.trim().toLowerCase()
  if (!needle) return undefined
  return sql`(instr(lower(${discounts.name}), ${needle}) > 0 or instr(lower(coalesce(${discounts.code}, '')), ${needle}) > 0)`
}

/** "fixed" values are taka on the wire and paisa in the database; percentages are plain percents. */
const discountValueToStored = (type: string, value: number) =>
  type === "fixed" ? toPaisa(value) : type === "percentage" ? value : 0
const discountValueFromStored = (type: string, value: number) => (type === "fixed" ? fromPaisa(value) : value)

function discountShapeError(type: string, value: number): string | null {
  if (type === "percentage" && !(value > 0 && value <= 100)) return "A percentage discount must be more than 0 and at most 100"
  if (type === "fixed" && !(value > 0 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6)) {
    return "A fixed discount must be more than 0, with at most 2 decimals"
  }
  return null
}

/** Dhaka calendar date, YYYY-MM-DD (the database CHECKs date(x) = x). */
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-31")

/** The cross-field rules the discounts CHECKs enforce, as messages instead of a failed insert. */
function discountRulesError(next: { type: string; maxDiscountAmount: number | null; startsAt: string | null; endsAt: string | null }): string | null {
  for (const date of [next.startsAt, next.endsAt]) {
    if (date === null) continue
    const parsed = new Date(`${date}T00:00:00Z`)
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return `${date} is not a real date`
  }
  if (next.startsAt !== null && next.endsAt !== null && next.endsAt < next.startsAt) return "The end date cannot be before the start date"
  if (next.maxDiscountAmount !== null && next.type !== "percentage") return "A maximum discount only applies to percentage discounts"
  return null
}

function discountToTaka<
  T extends { type: string; value: number; minOrderAmount: number; maxDiscountAmount: number | null },
>(row: T) {
  return {
    ...row,
    value: discountValueFromStored(row.type, row.value),
    minOrderAmount: fromPaisa(row.minOrderAmount),
    maxDiscountAmount: fromPaisaOrNull(row.maxDiscountAmount),
  }
}

function invalidTransition(c: Context, from: string, to: string, allowed: string[]) {
  return c.json(
    { error: `An order that is ${from} cannot be changed to ${to}`, code: "INVALID_TRANSITION" as const, allowed },
    409,
  )
}

function paymentBlocksConfirm(c: Context, from: string, failed: boolean) {
  return c.json(
    failed
      ? { error: "The payment failed. Switch the order to cash on delivery or cancel it.", code: "PAYMENT_FAILED" as const, allowed: allowedTransitions(from as OrderStatus, "failed") }
      : { error: "A manual payment is waiting for verification. Mark it paid or failed before confirming the order.", code: "PAYMENT_UNVERIFIED" as const, allowed: allowedTransitions(from as OrderStatus, "pending", true) },
    409,
  )
}

const coreAdminModule = new OpenAPIHono<AppEnv>()
  .openapi(listAdminOrdersRoute, async (c) => {
    const db = createDb(c.env.DB)
    const query = c.req.valid("query")
    const conditions = {
      q: searchOrders(query.q, { orderNumber: orders.orderNumber, phone: orders.customerPhone, name: orders.customerName }),
      status: anyOf(orders.orderStatus, csv(query.status)),
      payment: anyOf(paymentStatusSql, csv(query.payment)),
      awaitingPayment: anyOf(sql`case when ${hasPendingManualChargeSql} then '1' else '0' end`, csv(query.awaitingPayment)),
    }
    const counted = (column: SQL | typeof orders.orderStatus, skip: keyof typeof conditions) =>
      db
        .select({ value: sql<string>`${column}`, count: count() })
        .from(orders)
        .where(whereExcept(conditions, skip))
        .groupBy(column)
    // Table-qualified by hand: in a single-table select Drizzle renders ${col} without its table, which
    // would turn this into `order_id = id` inside order_items and always count 0.
    const itemCount = sql<number>`(select count(*) from order_items oi where oi.order_id = orders.id)`

    // The oldest pending manual charge of the order, as one JSON object (null when there is none).
    const pendingManual = sql<string | null>`(select json_object('methodNameBn', p.method_name_bn, 'methodNameEn', p.method_name_en, 'transactionId', p.transaction_id, 'amount', p.amount, 'createdAt', p.created_at)
      from payments p where p.order_id = orders.id and p.kind = 'charge' and p.status = 'pending' and p.provider in (select pm.code from payment_methods pm where pm.kind = 'manual')
      order by p.created_at, p.id limit 1)`

    const [rows, [matching], [everything], status, payment, awaiting] = await Promise.all([
      db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          channel: orders.channel,
          customerName: orders.customerName,
          customerPhone: orders.customerPhone,
          shippingAddress: orders.shippingAddressSnapshot,
          orderStatus: orders.orderStatus,
          paymentStatus: paymentStatusSql.as("payment_status"),
          totalAmount: orderTotalSql.mapWith(Number).as("total_amount"),
          placedAt: orders.placedAt,
          itemCount,
          awaitingPayment: pendingManual.as("awaiting_payment"),
        })
        .from(orders)
        .where(whereExcept(conditions))
        .orderBy(
          ...orderFrom(query.sort, { placedAt: orders.placedAt, amount: orderTotalSql }, [desc(orders.placedAt)]),
        )
        .limit(query.pageSize)
        .offset(offsetOf(query.page, query.pageSize)),
      db.select({ count: count() }).from(orders).where(whereExcept(conditions)),
      db.select({ count: count() }).from(orders),
      counted(orders.orderStatus, "status"),
      counted(paymentStatusSql, "payment"),
      counted(sql`case when ${hasPendingManualChargeSql} then '1' else '0' end`, "awaitingPayment"),
    ])
    return c.json(
      {
        orders: rows.map(({ awaitingPayment, ...row }) => {
          const waiting = awaitingPayment ? (JSON.parse(awaitingPayment) as { methodNameBn: string | null; methodNameEn: string | null; transactionId: string | null; amount: number; createdAt: string }) : null
          return {
            ...row,
            totalAmount: fromPaisa(row.totalAmount),
            awaitingPayment: waiting ? { ...waiting, amount: fromPaisa(waiting.amount) } : null,
            allowedTransitions: allowedTransitions(row.orderStatus, row.paymentStatus, waiting !== null),
          }
        }),
        total: matching?.count ?? 0,
        all: everything?.count ?? 0,
        facets: { status: toCounts(status), payment: toCounts(payment), awaitingPayment: toCounts(awaiting) },
      },
      200
    )
  })
  .openapi(updateOrderStatusRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const { orderStatus, note } = c.req.valid("json")

    const existing = await db
      .select({
        orderStatus: orders.orderStatus,
        paymentStatus: paymentStatusSql.as("payment_status"),
        awaitingPayment: sql<number>`${hasPendingManualChargeSql}`.mapWith(Number).as("awaiting_payment"),
      })
      .from(orders)
      .where(eq(orders.id, id))
      .get()
    if (!existing) throw new NotFoundError("Order not found")

    const from = existing.orderStatus
    // A manual payment must be verified before the order is confirmed, and a failed one must be switched to cash
    // on delivery (or the order cancelled): these have their own codes, so they are checked before the generic transition rule.
    if (orderStatus === "confirmed" && from === "pending") {
      if (existing.awaitingPayment) return paymentBlocksConfirm(c, from, false)
      if (existing.paymentStatus === "failed") return paymentBlocksConfirm(c, from, true)
    }
    const allowed = allowedTransitions(from, existing.paymentStatus)
    if (!allowed.includes(orderStatus)) return invalidTransition(c, from, orderStatus, allowed)

    const now = nowIso()
    const actor = c.get("authUser")?.id ?? null
    const reason = orderStatus === "refunded" ? "refund" : "cancel"
    // Every statement below runs in one D1 transaction and is gated on the order still being in
    // `from`, so of two concurrent transitions only the first applies and nothing of the second does.
    const still = sql`exists (select 1 from orders where id = ${id} and order_status = ${from})`
    // Payments are the source of truth for money. Delivery collects cash on delivery; a refund pays
    // back whatever is still paid. Both are idempotent and run after the order update.
    // A cancelled order no longer waits for its manual payment: the pending charge is cancelled with it.
    const afterUpdate: BatchItem<"sqlite">[] =
      orderStatus === "delivered"
        ? settleOnDelivery(db, id, now)
        : orderStatus === "refunded"
          ? refundOnRefund(db, id, now)
          : orderStatus === "cancelled"
            ? [
                db
                  .update(payments)
                  .set({ status: "cancelled" })
                  .where(sql`order_id = ${id} and kind = 'charge' and status = 'pending' and provider in (select code from payment_methods where kind = 'manual') and (select order_status from orders where id = ${id}) = 'cancelled'`),
              ]
            : []
    const statements: BatchItem<"sqlite">[] = [
      ...(restocks(from, orderStatus)
        ? [
            db.insert(stockMovements).select(
              db
                .select({
                  id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
                  variantId: sql<string>`variant_id`.as("variant_id"),
                  // Units already sent back through a return are not restocked twice (damaged ones never return to the shelf).
                  delta: sql<number>`sum(quantity - coalesce((select sum(r.quantity) from order_return_items r where r.order_item_id = order_items.id), 0))`.as("delta"),
                  reason: sql<string>`${reason}`.as("reason"),
                  orderId: sql<string>`${id}`.as("order_id"),
                  note: sql<string | null>`null`.as("note"),
                  actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
                  createdAt: sql<string>`${now}`.as("created_at"),
                })
                .from(orderItems)
                .where(sql`order_id = ${id} and ${still}`)
                .groupBy(sql`variant_id`)
                .having(sql`sum(quantity - coalesce((select sum(r.quantity) from order_return_items r where r.order_item_id = order_items.id), 0)) > 0`),
            ),
            db
              .update(variants)
              .set({
                stockQuantity: sql`stock_quantity + (select sum(quantity - coalesce((select sum(r.quantity) from order_return_items r where r.order_item_id = order_items.id), 0)) from order_items where order_id = ${id} and variant_id = variants.id)`,
                updatedAt: now,
              })
              .where(sql`id in (select variant_id from order_items where order_id = ${id}) and ${still}`),
          ]
        : []),
      db.insert(orderEvents).select(
        db
          .select({
            id: sql<string>`lower(hex(randomblob(16)))`.as("id"),
            orderId: sql<string>`orders.id`.as("order_id"),
            toStatus: sql<string>`${orderStatus}`.as("to_status"),
            actorUserId: sql<string | null>`${actor}`.as("actor_user_id"),
            note: sql<string | null>`${note ?? null}`.as("note"),
            createdAt: sql<string>`${now}`.as("created_at"),
          })
          .from(orders)
          .where(sql`orders.id = ${id} and orders.order_status = ${from}`),
      ),
      db
        .update(orders)
        .set({ orderStatus, updatedAt: now })
        .where(and(eq(orders.id, id), eq(orders.orderStatus, from)))
        .returning({ id: orders.id }),
      ...afterUpdate,
    ]
    const orderUpdateIndex = statements.length - afterUpdate.length - 1
    let results: unknown[]
    try {
      results = (await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])) as unknown[]
    } catch (error) {
      // The trigger order_events_confirm_requires_payment fired: a manual payment was added after the check above.
      const waiting = orderStatus === "confirmed" && (await db.select({ waiting: sql<number>`${hasPendingManualChargeSql}`.mapWith(Number) }).from(orders).where(eq(orders.id, id)).get())?.waiting
      if (waiting) return paymentBlocksConfirm(c, from, false)
      throw error
    }
    const changed = (results[orderUpdateIndex] as { id: string }[]).length > 0
    if (!changed) {
      const latest = await db
        .select({ orderStatus: orders.orderStatus, paymentStatus: paymentStatusSql.as("payment_status") })
        .from(orders)
        .where(eq(orders.id, id))
        .get()
      const current = latest?.orderStatus ?? from
      return invalidTransition(c, current, orderStatus, allowedTransitions(current, latest?.paymentStatus ?? "pending"))
    }

    return c.json({ id, orderStatus, allowedTransitions: allowedTransitions(orderStatus, orderStatus === "delivered" ? "paid" : existing.paymentStatus) }, 200)
  })
  .openapi(getAdminOrderRoute, async (c) => c.json({ order: await readAdminOrder(createDb(c.env.DB), c.req.valid("param").id) }, 200))
  .openapi(createAdminCategoryRoute, async (c) => {
    const db = createDb(c.env.DB)
    const body = c.req.valid("json")

    const name = body.name.trim()
    const slug = body.slug.trim().toLowerCase()
    if (!slug) return c.json({ error: "Slug is required" }, 400)

    const slugTaken = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).get()
    if (slugTaken) return c.json({ error: `Slug "${slug}" already exists` }, 400)

    if (body.parentId) {
      const parent = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, body.parentId)).get()
      if (!parent) return c.json({ error: "Parent category not found" }, 400)
    }

    const last = await db
      .select({ sortOrder: categories.sortOrder })
      .from(categories)
      .orderBy(desc(categories.sortOrder))
      .get()

    const id = `cat-${crypto.randomUUID().slice(0, 8)}`
    await db.insert(categories).values({
      id,
      parentId: body.parentId ?? null,
      name,
      slug,
      description: body.description?.trim() || null,
      coverImage: body.coverImage?.trim() || null,
      sortOrder: (last?.sortOrder ?? 0) + 1,
      status: "active",
    })

    return c.json({ id, ok: true }, 201)
  })
  .openapi(
    createRoute({
      method: "get",
      path: "/categories",
      tags: ["Admin"],
      responses: {
        200: {
          description: "List all categories",
          content: {
            "application/json": {
              schema: z.object({
                categories: z.array(
                  z.object({
                    id: z.string(),
                    name: z.string(),
                    slug: z.string(),
                    description: z.string().nullable(),
                    coverImage: z.string().nullable(),
                    parentId: z.string().nullable(),
                    sortOrder: z.number(),
                    isActive: z.boolean(),
                  })
                ),
              }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const rows = await db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          coverImage: categories.coverImage,
          parentId: categories.parentId,
          sortOrder: categories.sortOrder,
          isActive: sql<boolean>`${categories.status} = 'active'`.mapWith(Boolean),
        })
        .from(categories)
        .orderBy(asc(categories.sortOrder))
      return c.json({ categories: rows }, 200)
    }
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/categories/{id}",
      tags: ["Admin"],
      request: {
        params: z.object({ id: z.string() }),
        body: {
          content: {
            "application/json": {
              schema: z.object({
                name: z.string().optional(),
                slug: slugSchema.optional(),
                description: z.string().nullable().optional(),
                parentId: z.string().nullable().optional(),
                coverImage: z.string().nullable().optional(),
                sortOrder: z.number().int().optional(),
                isActive: z.boolean().optional(),
              }),
            },
          },
        },
      },
      responses: {
        400: {
          description: "Validation error",
          content: { "application/json": { schema: z.object({ error: z.string(), ok: z.boolean().optional() }) } },
        },
        200: {
          description: "Category updated",
          content: {
            "application/json": {
              schema: z.object({ id: z.string(), ok: z.boolean() }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      const body = c.req.valid("json")
      const existing = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id)).get()
      if (!existing) throw new NotFoundError("Category not found")
      if (body.parentId === id) return c.json({ error: "A category cannot be its own parent", ok: false }, 400)
      if (body.slug !== undefined) {
        const slugTaken = await db
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.slug, body.slug), ne(categories.id, id)))
          .get()
        if (slugTaken) return c.json({ error: `Slug "${body.slug}" already exists`, ok: false }, 400)
      }
      await db
        .update(categories)
        .set({
          name: body.name,
          slug: body.slug,
          parentId: body.parentId,
          description: body.description,
          coverImage: body.coverImage,
          sortOrder: body.sortOrder,
          status: body.isActive === undefined ? undefined : body.isActive ? "active" : "archived",
          updatedAt: nowIso(),
        })
        .where(eq(categories.id, id))
      return c.json({ id, ok: true }, 200)
    }
  )
  // ─── Analytics (Dashboard KPIs & Trends) ──────────────────────────────────
  .openapi(
    createRoute({
      method: "get",
      path: "/analytics",
      tags: ["Admin"],
      request: {
        query: z.object({
          period: z.coerce.number().int().min(1).max(365).optional(),
        }),
      },
      responses: {
        200: {
          description: "Dashboard analytics summary, revenue trend, and breakdowns",
          content: {
            "application/json": {
              schema: z.object({
                kpis: z.object({
                  totalRevenue: z.number(),
                  todayRevenue: z.number(),
                  totalOrders: z.number(),
                  pendingOrders: z.number(),
                  avgOrderValue: z.number(),
                  totalProducts: z.number(),
                  lowStockCount: z.number(),
                  outOfStockCount: z.number(),
                  activeDiscounts: z.number(),
                  publishedStorefrontCount: z.number(),
                }),
                revenueTrend: z.array(
                  z.object({
                    date: z.string(),
                    label: z.string(),
                    revenue: z.number(),
                    orders: z.number(),
                  })
                ),
                statusBreakdown: z.array(
                  z.object({
                    status: z.string(),
                    count: z.number(),
                  })
                ),
                categoryBreakdown: z.array(
                  z.object({
                    name: z.string(),
                    productCount: z.number(),
                    stockValue: z.number(),
                  })
                ),
              }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const periodDays = c.req.valid("query").period ?? 14
      // Days are Dhaka calendar days (UTC+6), not UTC days.
      const todayKey = dhakaDate()
      const dayKeys = Array.from({ length: periodDays }, (_, i) =>
        dhakaDate(new Date(Date.now() - (periodDays - 1 - i) * 86_400_000)),
      )
      const day = sql.raw(dhakaDayOf("placed_at"))
      const live = sql`order_status not in ('cancelled', 'refunded')`

      const [orderRows, totals, trendRows, productRows, categoryRows, discountRows, storefrontRows] = await Promise.all([
        db.select({ orderStatus: orders.orderStatus, count: count() }).from(orders).groupBy(orders.orderStatus),
        db
          .select({
            revenue: sql<number>`coalesce(sum(case when ${live} then ${orderTotalSql} end), 0)`.mapWith(Number),
            today: sql<number>`coalesce(sum(case when ${live} and ${day} = ${todayKey} then ${orderTotalSql} end), 0)`.mapWith(Number),
            live: sql<number>`coalesce(sum(case when ${live} then 1 end), 0)`.mapWith(Number),
          })
          .from(orders)
          .get(),
        db
          .select({
            date: sql<string>`${day}`,
            revenue: sql<number>`sum(${orderTotalSql})`.mapWith(Number),
            orders: count(),
          })
          .from(orders)
          .where(sql`${live} and ${day} >= ${dayKeys[0]}`)
          .groupBy(sql`${day}`),
        db
          .select({
            categoryId: products.categoryId,
            // Table-qualified by hand (see products.ts): the value of a product is the sum over its live variants.
            stockValue: sql<number>`coalesce((select sum(variants.price * variants.stock_quantity) from variants where variants.product_id = products.id and variants.status = 'active' and variants.stock_quantity > 0), 0)`.mapWith(Number),
          })
          .from(products),
        db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.sortOrder)),
        db.select({ status: effectiveDiscountStatus() }).from(discounts).where(isNull(discounts.deletedAt)),
        db.select({ status: storefrontProducts.status }).from(storefrontProducts),
      ])

      // Low and out are counted per active variant against its own threshold (see lib/variants.ts).
      const levels = await db
        .select({
          low: sql<number>`coalesce(sum(case when ${variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)} = 'low' then 1 else 0 end), 0)`.mapWith(Number),
          out: sql<number>`coalesce(sum(case when ${variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)} = 'out' then 1 else 0 end), 0)`.mapWith(Number),
        })
        .from(variants)
        .where(eq(variants.status, "active"))
        .get()

      const totalRevenue = fromPaisa(totals?.revenue ?? 0)
      const todayRevenue = fromPaisa(totals?.today ?? 0)
      const liveOrders = totals?.live ?? 0
      const totalOrders = orderRows.reduce((sum, row) => sum + row.count, 0)
      const trendByDay = new Map(trendRows.map((row) => [row.date, row]))
      const revenueTrend = dayKeys.map((date) => ({
        date,
        label: date.slice(5), // MM-DD
        revenue: fromPaisa(trendByDay.get(date)?.revenue ?? 0),
        orders: trendByDay.get(date)?.orders ?? 0,
      }))

      // Status breakdown
      const statusBreakdown = orderRows.map((row) => ({ status: row.orderStatus, count: row.count }))

      // Category inventory breakdown
      const catMap = new Map<string, { productCount: number; stockValue: number }>()
      for (const p of productRows) {
        const cur = catMap.get(p.categoryId) ?? { productCount: 0, stockValue: 0 }
        cur.productCount += 1
        cur.stockValue += fromPaisa(p.stockValue)
        catMap.set(p.categoryId, cur)
      }
      const categoryBreakdown = categoryRows.map((cat) => {
        const stats = catMap.get(cat.id) ?? { productCount: 0, stockValue: 0 }
        return {
          name: cat.name,
          productCount: stats.productCount,
          stockValue: stats.stockValue,
        }
      })

      return c.json(
        {
          kpis: {
            totalRevenue,
            todayRevenue,
            totalOrders,
            pendingOrders: orderRows.find((o) => o.orderStatus === "pending")?.count ?? 0,
            avgOrderValue: liveOrders > 0 ? Math.round(totalRevenue / liveOrders) : 0,
            totalProducts: productRows.length,
            lowStockCount: levels?.low ?? 0,
            outOfStockCount: levels?.out ?? 0,
            activeDiscounts: discountRows.filter((d) => d.status === "active")
              .length,
            publishedStorefrontCount: storefrontRows.filter(
              (sp) => sp.status === "published"
            ).length,
          },
          revenueTrend,
          statusBreakdown,
          categoryBreakdown,
        },
        200
      )
    }
  )
  // ─── Discounts ────────────────────────────────────────────────────────────
  .openapi(
    createRoute({
      method: "get",
      path: "/discounts",
      tags: ["Admin"],
      request: {
        query: z.object({
          ...listParams,
          status: facetParam("Discount statuses, comma separated"),
          type: facetParam("Discount types, comma separated"),
        }),
      },
      responses: {
        200: {
          description: "List all discounts",
          content: {
            "application/json": {
              schema: z.object({
                discounts: z.array(
                  z.object({
                    id: z.string(),
                    code: z.string().nullable(),
                    name: z.string(),
                    description: z.string().nullable(),
                    type: z.enum(["percentage", "fixed", "free_delivery"]),
                    value: z.number(),
                    minOrderAmount: z.number(),
                    maxDiscountAmount: z.number().nullable(),
                    usageLimit: z.number().nullable(),
                    usageCount: z.number(),
                    startsAt: z.string().nullable(),
                    endsAt: z.string().nullable(),
                    status: z.enum(["active", "scheduled", "expired", "disabled"]),
                    createdAt: z.string(),
                  })
                ),
                total: z.number(),
                all: z.number(),
                facets: facetCountsSchema,
              }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const query = c.req.valid("query")
      // The status shown (and filtered, and counted) is derived from dates and usage, not the stored label.
      const status = effectiveDiscountStatus()
      const conditions = {
        live: isNull(discounts.deletedAt),
        q: searchDiscounts(query.q),
        status: anyOf(status, csv(query.status)),
        type: anyOf(discounts.type, csv(query.type)),
      }
      const counted = (column: SQL | typeof discounts.type, skip: keyof typeof conditions) =>
        db
          .select({ value: sql<string>`${column}`, count: count() })
          .from(discounts)
          .where(whereExcept(conditions, skip))
          .groupBy(column)
      const [rows, [matching], [everything], statusCounts, type] = await Promise.all([
        db
          .select({
            id: discounts.id,
            code: discounts.code,
            name: discounts.name,
            description: discounts.description,
            type: discounts.type,
            value: discounts.value,
            minOrderAmount: discounts.minOrderAmount,
            maxDiscountAmount: discounts.maxDiscountAmount,
            usageLimit: discounts.usageLimit,
            usageCount: discountUsageSql.mapWith(Number),
            startsAt: discounts.startsAt,
            endsAt: discounts.endsAt,
            status: sql<DiscountStatus>`${status}`,
            createdAt: discounts.createdAt,
          })
          .from(discounts)
          .where(whereExcept(conditions))
          .orderBy(
            ...orderFrom(
              query.sort,
              { name: discounts.name, usage: discountUsageSql, createdAt: discounts.createdAt },
              [desc(discounts.createdAt)],
            ),
          )
          .limit(query.pageSize)
          .offset(offsetOf(query.page, query.pageSize)),
        db.select({ count: count() }).from(discounts).where(whereExcept(conditions)),
        db.select({ count: count() }).from(discounts).where(isNull(discounts.deletedAt)),
        counted(status, "status"),
        counted(discounts.type, "type"),
      ])
      return c.json(
        {
          discounts: rows.map(discountToTaka),
          total: matching?.count ?? 0,
          all: everything?.count ?? 0,
          facets: { status: toCounts(statusCounts), type: toCounts(type) },
        },
        200
      )
    }
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/discounts",
      tags: ["Admin"],
      request: {
        body: {
          content: {
            "application/json": {
              schema: z.object({
                code: z.string().nullable().optional(),
                name: z.string().min(1),
                description: z.string().nullable().optional(),
                type: z.enum(["percentage", "fixed", "free_delivery"]),
                value: z.number().min(0),
                minOrderAmount: takaAmount.default(0),
                maxDiscountAmount: takaPositive.nullable().optional(),
                usageLimit: z.number().int().positive().nullable().optional(),
                startsAt: dateOnly.nullable().optional(),
                endsAt: dateOnly.nullable().optional(),
                /** Only the switch is stored; scheduled and expired follow from the dates and the usage. */
                status: z.enum(discountStatuses).default("active"),
              }),
            },
          },
        },
      },
      responses: {
        400: {
          description: "Validation error",
          content: { "application/json": { schema: z.object({ error: z.string(), ok: z.boolean().optional() }) } },
        },
        201: {
          description: "Discount created",
          content: {
            "application/json": {
              schema: z.object({ id: z.string(), ok: z.boolean() }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const body = c.req.valid("json")
      const code = body.code ? body.code.trim().toUpperCase() : null
      if (code && (await db.select({ id: discounts.id }).from(discounts).where(and(sql`upper(${discounts.code}) = ${code}`, isNull(discounts.deletedAt))).get())) {
        return c.json({ error: `Code "${code}" is already in use` }, 400)
      }
      const shapeError = discountShapeError(body.type, body.value)
      if (shapeError) return c.json({ error: shapeError }, 400)
      const rulesError = discountRulesError({ type: body.type, maxDiscountAmount: body.maxDiscountAmount ?? null, startsAt: body.startsAt ?? null, endsAt: body.endsAt ?? null })
      if (rulesError) return c.json({ error: rulesError }, 400)
      const id = `disc-${crypto.randomUUID().slice(0, 8)}`
      await db.insert(discounts).values({
        id,
        code,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        type: body.type,
        value: discountValueToStored(body.type, body.value),
        minOrderAmount: toPaisa(body.minOrderAmount),
        maxDiscountAmount: toPaisaOrNull(body.maxDiscountAmount),
        usageLimit: body.usageLimit ?? null,
        startsAt: body.startsAt ?? null,
        endsAt: body.endsAt ?? null,
        status: body.status,
      })
      return c.json({ id, ok: true }, 201)
    }
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/discounts/{id}",
      tags: ["Admin"],
      request: {
        params: z.object({ id: z.string() }),
        body: {
          content: {
            "application/json": {
              schema: z.object({
                code: z.string().nullable().optional(),
                name: z.string().min(1).optional(),
                description: z.string().nullable().optional(),
                type: z.enum(["percentage", "fixed", "free_delivery"]).optional(),
                value: z.number().min(0).optional(),
                minOrderAmount: takaAmount.optional(),
                maxDiscountAmount: takaPositive.nullable().optional(),
                usageLimit: z.number().int().positive().nullable().optional(),
                startsAt: dateOnly.nullable().optional(),
                endsAt: dateOnly.nullable().optional(),
                status: z.enum(discountStatuses).optional(),
              }),
            },
          },
        },
      },
      responses: {
        400: {
          description: "Validation error",
          content: { "application/json": { schema: z.object({ error: z.string(), ok: z.boolean().optional() }) } },
        },
        200: {
          description: "Discount updated",
          content: {
            "application/json": {
              schema: z.object({ id: z.string(), ok: z.boolean() }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      const body = c.req.valid("json")

      const existing = await db.select().from(discounts).where(and(eq(discounts.id, id), isNull(discounts.deletedAt))).get()
      if (!existing) throw new NotFoundError("Discount not found")

      const code = body.code === undefined ? undefined : body.code ? body.code.trim().toUpperCase() : null
      if (code) {
        const codeTaken = await db
          .select({ id: discounts.id })
          .from(discounts)
          .where(and(sql`upper(${discounts.code}) = ${code}`, ne(discounts.id, id), isNull(discounts.deletedAt)))
          .get()
        if (codeTaken) return c.json({ error: `Code "${code}" is already in use` }, 400)
      }
      // Validate the type and value together, as they will be after this change.
      const nextType = body.type ?? existing.type
      const nextValue =
        body.value ?? (body.type === undefined || body.type === existing.type ? discountValueFromStored(existing.type, existing.value) : undefined)
      if (body.type !== undefined || body.value !== undefined) {
        const shapeError = discountShapeError(nextType, nextValue ?? 0)
        if (shapeError) return c.json({ error: shapeError }, 400)
      }

      // A type other than percentage has no maximum, so changing to one clears it unless the caller says otherwise.
      const nextMax = body.maxDiscountAmount === undefined ? (nextType === "percentage" ? existing.maxDiscountAmount : null) : toPaisaOrNull(body.maxDiscountAmount)
      const rulesError = discountRulesError({
        type: nextType,
        maxDiscountAmount: nextMax,
        startsAt: body.startsAt === undefined ? existing.startsAt : body.startsAt,
        endsAt: body.endsAt === undefined ? existing.endsAt : body.endsAt,
      })
      if (rulesError) return c.json({ error: rulesError }, 400)
      if (body.usageLimit !== undefined && body.usageLimit !== null) {
        const used = await db.select({ used: discountUsageSql.mapWith(Number) }).from(discounts).where(eq(discounts.id, id)).get()
        if ((used?.used ?? 0) > body.usageLimit) return c.json({ error: `${used?.used} orders already used this code, so the limit cannot be lower` }, 400)
      }

      await db
        .update(discounts)
        .set({
          code,
          name: body.name?.trim(),
          description: body.description === undefined ? undefined : body.description?.trim() || null,
          type: body.type,
          value:
            body.value === undefined && body.type === undefined
              ? undefined
              : discountValueToStored(nextType, nextValue ?? 0),
          minOrderAmount: body.minOrderAmount === undefined ? undefined : toPaisa(body.minOrderAmount),
          maxDiscountAmount: body.maxDiscountAmount === undefined && nextType === existing.type ? undefined : nextMax,
          usageLimit: body.usageLimit,
          startsAt: body.startsAt,
          endsAt: body.endsAt,
          status: body.status,
          updatedAt: nowIso(),
        })
        .where(eq(discounts.id, id))

      return c.json({ id, ok: true }, 200)
    }
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/discounts/{id}",
      tags: ["Admin"],
      request: {
        params: z.object({ id: z.string() }),
      },
      responses: {
        200: {
          description: "Discount deleted",
          content: {
            "application/json": {
              schema: z.object({ id: z.string(), ok: z.boolean() }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      // Soft delete: orders keep pointing at the discount, so the code they used stays reachable.
      const now = nowIso()
      await db
        .update(discounts)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(discounts.id, id), isNull(discounts.deletedAt)))
      return c.json({ id, ok: true }, 200)
    }
  )
  // ─── Store Settings (one typed endpoint per group) ─────────────────────────
  // Staff may read, only the owner may write (see auth/roles.ts).
  .openapi(
    createRoute({
      method: "get",
      path: "/settings/store",
      tags: ["Admin"],
      responses: { 200: { description: "Store profile", content: { "application/json": { schema: storeProfileSchema } } } },
    }),
    async (c) => c.json(await readStoreProfile(createDb(c.env.DB)), 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/settings/store",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: storeProfileSchema.partial() } } } },
      responses: { 200: { description: "Saved store profile", content: { "application/json": { schema: storeProfileSchema } } } },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      await db.batch(saveStoreProfile(db, c.req.valid("json")) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
      return c.json(await readStoreProfile(db), 200)
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/settings/tracking",
      tags: ["Admin"],
      responses: {
        200: {
          description: "Tracking settings. The Meta token is a Worker secret and is never returned, only whether it is configured.",
          content: { "application/json": { schema: trackingSchema.extend({ metaAccessTokenConfigured: z.boolean() }) } },
        },
      },
    }),
    async (c) => c.json({ ...(await readTracking(createDb(c.env.DB))), metaAccessTokenConfigured: Boolean(c.env.META_ACCESS_TOKEN) }, 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/settings/tracking",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: trackingSchema.partial() } } } },
      responses: {
        200: {
          description: "Saved tracking settings",
          content: { "application/json": { schema: trackingSchema.extend({ metaAccessTokenConfigured: z.boolean() }) } },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      await db.batch(saveTracking(db, c.req.valid("json")) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
      return c.json({ ...(await readTracking(db)), metaAccessTokenConfigured: Boolean(c.env.META_ACCESS_TOKEN) }, 200)
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/settings/homepage",
      tags: ["Admin"],
      responses: { 200: { description: "Online store homepage text", content: { "application/json": { schema: homepageSchema } } } },
    }),
    async (c) => c.json(await readHomepage(createDb(c.env.DB)), 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/settings/homepage",
      tags: ["Admin"],
      request: { body: { content: { "application/json": { schema: homepageSchema.partial() } } } },
      responses: { 200: { description: "Saved homepage text", content: { "application/json": { schema: homepageSchema } } } },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      await db.batch(saveHomepage(db, c.req.valid("json")) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
      return c.json(await readHomepage(db), 200)
    },
  )
  // ─── Delivery Zones ───────────────────────────────────────────────────────
  .openapi(
    createRoute({
      method: "get",
      path: "/delivery-zones",
      tags: ["Admin"],
      responses: {
        200: {
          description: "List all delivery zones",
          content: {
            "application/json": {
              schema: z.object({
                zones: z.array(
                  z.object({
                    id: z.string(),
                    name: z.string(),
                    city: z.string(),
                    deliveryFee: z.number(),
                    freeDeliveryThreshold: z.number(),
                    estimatedMinutes: z.number(),
                    isActive: z.boolean(),
                  })
                ),
              }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const rows = await db
        .select({
          id: deliveryZones.id,
          name: deliveryZones.name,
          city: deliveryZones.city,
          deliveryFee: deliveryZones.deliveryFee,
          freeDeliveryThreshold: deliveryZones.freeDeliveryThreshold,
          estimatedMinutes: deliveryZones.estimatedMinutes,
          isActive: sql<boolean>`${deliveryZones.status} = 'active'`.mapWith(Boolean),
        })
        .from(deliveryZones)
        .orderBy(asc(deliveryZones.name))
      return c.json(
        {
          zones: rows.map((zone) => ({
            ...zone,
            deliveryFee: fromPaisa(zone.deliveryFee),
            freeDeliveryThreshold: fromPaisa(zone.freeDeliveryThreshold),
          })),
        },
        200,
      )
    }
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/delivery-zones/{id}",
      tags: ["Admin"],
      request: {
        params: z.object({ id: z.string() }),
        body: {
          content: {
            "application/json": {
              schema: z.object({
                name: z.string().optional(),
                city: z.string().optional(),
                deliveryFee: takaAmount.optional(),
                freeDeliveryThreshold: takaAmount.optional(),
                estimatedMinutes: z.number().int().min(1).optional(),
                isActive: z.boolean().optional(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: "Delivery zone updated",
          content: {
            "application/json": {
              schema: z.object({ id: z.string(), ok: z.boolean() }),
            },
          },
        },
      },
    }),
    async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      const body = c.req.valid("json")
      const updated = await db
        .update(deliveryZones)
        .set({
          name: body.name,
          city: body.city,
          deliveryFee: body.deliveryFee === undefined ? undefined : toPaisa(body.deliveryFee),
          freeDeliveryThreshold: body.freeDeliveryThreshold === undefined ? undefined : toPaisa(body.freeDeliveryThreshold),
          estimatedMinutes: body.estimatedMinutes,
          status: body.isActive === undefined ? undefined : body.isActive ? "active" : "inactive",
        })
        .where(eq(deliveryZones.id, id))
        .returning({ id: deliveryZones.id })
        .get()
      if (!updated) throw new NotFoundError("Delivery zone not found")
      return c.json({ id, ok: true }, 200)
    }
  )

/** Orders, categories, discounts, delivery zones, settings and analytics live here; products and the catalog libraries have their own files. */
export const adminModule = new OpenAPIHono<AppEnv>().route("/", coreAdminModule).route("/", productsModule).route("/", inventoryModule).route("/", paymentsModule).route("/", catalogModule).route("/", ordersModule).route("/", customersModule).route("/", menusModule).route("/", storefrontAdminModule)
