import type { BatchItem } from "drizzle-orm/batch"
import { OpenAPIHono } from "@hono/zod-openapi"
import { and, asc, count, desc, eq, gte, ne, notInArray, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { categories, orderItems, orders, products, stockMovements, storefrontProducts, user, variants } from "../../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../../lib/app-errors"
import { offsetOf, orderFrom, search } from "../../../lib/list"
import { categoryTrail, fillDays, marginPercent, summaryDays, windowStartIso } from "./summary"
import { nowIso } from "../../../lib/time"
import type { AppEnv } from "../../../lib/types"
import { loadVariantTitles, variantLevelSql } from "./variants"
import { listProducts, loadProductDetail } from "./queries"
import { saveProduct, storefrontUpdate } from "./save-product"
import { createProductRoute, deleteProductRoute, getProductRoute, listProductsRoute, patchProductRoute, productSummaryRoute, replaceProductRoute, stockMovementsRoute, stockReconciliationRoute, variantListRoute } from "./contracts"
import { fromPaisa, fromPaisaOrNull } from "../../../lib/money"

export const productsRoutes = new OpenAPIHono<AppEnv>()
  .openapi(listProductsRoute, async (c) => {
    const db = createDb(c.env.DB)
    const [list, summary] = await Promise.all([
      listProducts(db, c.req.valid("query")),
      db
        .select({
          units: sql<number>`coalesce(sum(case when stock_quantity > 0 then stock_quantity end), 0)`.mapWith(Number),
          value: sql<number>`coalesce(sum(case when stock_quantity > 0 then price * stock_quantity end), 0) / 100.0`.mapWith(Number),
        })
        .from(variants)
        .where(eq(variants.status, "active"))
        .get(),
    ])
    // Low and out count variants against their own threshold (a product's level is only the worst of them).
    const levelOf = variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)
    const levelCounts = await db
      .select({
        low: sql<number>`coalesce(sum(case when ${levelOf} = 'low' then 1 else 0 end), 0)`.mapWith(Number),
        out: sql<number>`coalesce(sum(case when ${levelOf} = 'out' then 1 else 0 end), 0)`.mapWith(Number),
      })
      .from(variants)
      .where(eq(variants.status, "active"))
      .get()
    return c.json({ ...list, summary: { units: summary?.units ?? 0, value: summary?.value ?? 0, low: levelCounts?.low ?? 0, out: levelCounts?.out ?? 0 } }, 200)
  })
  .openapi(getProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const product = await loadProductDetail(db, c.req.valid("param").id)
    if (!product) throw new NotFoundError("Product not found")
    return c.json({ product }, 200)
  })
  .openapi(createProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const id = await saveProduct(db, c.env.DB, null, c.req.valid("json"))
    return c.json({ id, ok: true }, 201)
  })
  .openapi(replaceProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    await saveProduct(db, c.env.DB, id, c.req.valid("json"))
    return c.json({ id, ok: true }, 200)
  })
  .openapi(patchProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    if (body.categoryId && !(await db.select({ id: categories.id }).from(categories).where(eq(categories.id, body.categoryId)).get())) {
      throw new NotFoundError("Category not found")
    }
    const sf = body.storefront
    if (sf?.slug !== undefined) {
      const slugTaken = await db
        .select({ id: storefrontProducts.id })
        .from(storefrontProducts)
        .where(and(eq(storefrontProducts.slug, sf.slug), ne(storefrontProducts.productId, id)))
        .get()
      if (slugTaken) throw new BadRequestError(`Slug "${sf.slug}" is already in use`, "SLUG_TAKEN")
    }
    const now = nowIso()
    const statements: BatchItem<"sqlite">[] = [
      db.update(products).set({ name: body.name, categoryId: body.categoryId, description: body.description, status: body.status, updatedAt: now }).where(eq(products.id, id)),
    ]
    if (sf) statements.push(storefrontUpdate(db, id, sf, now))
    await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
    return c.json({ id, ok: true }, 200)
  })
  .openapi(deleteProductRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    const usedByOrder = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .innerJoin(variants, eq(variants.id, orderItems.variantId))
      .where(eq(variants.productId, id))
      .get()
    if (usedByOrder) throw new ConflictError("This product belongs to existing orders and cannot be deleted. Archive it instead.", "HAS_ORDERS")
    await db.delete(products).where(eq(products.id, id))
    return c.json({ success: true, id }, 200)
  })
  .openapi(variantListRoute, async (c) => {
    const db = createDb(c.env.DB)
    const query = c.req.valid("query")
    const needle = query.barcode?.trim() || undefined
    const where = and(
      query.q ? search(query.q, [variants.sku, variants.barcode, products.name]) : undefined,
      needle ? eq(variants.barcode, needle) : undefined,
    )
    const [rows, [matching], [everything]] = await Promise.all([
      db
        .select({
          id: variants.id,
          productId: variants.productId,
          productName: products.name,
          sku: variants.sku,
          barcode: variants.barcode,
          stockQuantity: variants.stockQuantity,
          continueSelling: variants.continueSelling,
          status: variants.status,
        })
        .from(variants)
        .innerJoin(products, eq(products.id, variants.productId))
        .where(where)
        .orderBy(...orderFrom(query.sort, { name: products.name, sku: variants.sku, stock: variants.stockQuantity }, [asc(products.name), asc(variants.position)]))
        .limit(query.pageSize)
        .offset(offsetOf(query.page, query.pageSize)),
      db.select({ count: count() }).from(variants).innerJoin(products, eq(products.id, variants.productId)).where(where),
      db.select({ count: count() }).from(variants),
    ])
    const titles = await loadVariantTitles(db, rows.map((row) => row.id))
    return c.json(
      {
        rows: rows.map((row) => ({ ...row, titleBn: titles.get(row.id)?.bn ?? "", titleEn: titles.get(row.id)?.en ?? "" })),
        total: matching?.count ?? 0,
        all: everything?.count ?? 0,
        facets: {},
      },
      200,
    )
  })
  .openapi(stockMovementsRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const { variantId, page, pageSize } = c.req.valid("query")
    if (!(await db.select({ id: products.id }).from(products).where(eq(products.id, id)).get())) throw new NotFoundError("Product not found")
    const where = and(eq(variants.productId, id), variantId ? eq(stockMovements.variantId, variantId) : undefined)
    const [movements, totalRow] = await Promise.all([
      db
        .select({
          id: stockMovements.id,
          variantId: stockMovements.variantId,
          sku: variants.sku,
          delta: stockMovements.delta,
          reason: stockMovements.reason,
          note: stockMovements.note,
          orderId: stockMovements.orderId,
          orderNumber: orders.orderNumber,
          actorName: user.name,
          createdAt: stockMovements.createdAt,
        })
        .from(stockMovements)
        .innerJoin(variants, eq(variants.id, stockMovements.variantId))
        .leftJoin(orders, eq(orders.id, stockMovements.orderId))
        .leftJoin(user, eq(user.id, stockMovements.actorUserId))
        .where(where)
        .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
        .limit(pageSize)
        .offset(offsetOf(page, pageSize)),
      db.select({ count: count() }).from(stockMovements).innerJoin(variants, eq(variants.id, stockMovements.variantId)).where(where).get(),
    ])
    const titles = await loadVariantTitles(db, [...new Set(movements.map((movement) => movement.variantId))])
    return c.json(
      {
        movements: movements.map((movement) => ({ ...movement, titleBn: titles.get(movement.variantId)?.bn ?? "", titleEn: titles.get(movement.variantId)?.en ?? "" })),
        total: totalRow?.count ?? 0,
        page,
        pageSize,
      },
      200,
    )
  })
  .openapi(productSummaryRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const product = await db.select({ id: products.id, categoryId: products.categoryId }).from(products).where(eq(products.id, id)).get()
    if (!product) throw new NotFoundError("Product not found")
    const now = new Date()
    // Sales count every order that was not cancelled or refunded; revenue is the line total before order level discounts.
    const sold = and(eq(variants.productId, id), notInArray(orders.orderStatus, ["cancelled", "refunded"]), gte(orders.placedAt, windowStartIso(now)))
    const day = sql<string>`substr(datetime(${orders.placedAt}, '+6 hours'), 1, 10)`
    const lineRevenue = sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPrice}), 0)`.mapWith(Number)
    const [daily, totals, stock, allCategories, recent] = await Promise.all([
      db
        .select({ date: day, units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`.mapWith(Number), revenue: lineRevenue })
        .from(orderItems)
        .innerJoin(variants, eq(variants.id, orderItems.variantId))
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(sold)
        .groupBy(day),
      db
        .select({
          orders: sql<number>`count(distinct ${orders.id})`.mapWith(Number),
          cost: sql<number>`coalesce(sum(case when ${orderItems.unitCost} is not null then ${orderItems.quantity} * ${orderItems.unitCost} end), 0)`.mapWith(Number),
          costedRevenue: sql<number>`coalesce(sum(case when ${orderItems.unitCost} is not null then ${orderItems.quantity} * ${orderItems.unitPrice} end), 0)`.mapWith(Number),
        })
        .from(orderItems)
        .innerJoin(variants, eq(variants.id, orderItems.variantId))
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(sold)
        .get(),
      db
        .select({
          onHand: sql<number>`coalesce(sum(case when ${variants.stockQuantity} > 0 then ${variants.stockQuantity} end), 0)`.mapWith(Number),
          retail: sql<number>`coalesce(sum(case when ${variants.stockQuantity} > 0 then ${variants.price} * ${variants.stockQuantity} end), 0)`.mapWith(Number),
          cost: sql<number | null>`sum(case when ${variants.stockQuantity} > 0 and ${variants.costPrice} is not null then ${variants.costPrice} * ${variants.stockQuantity} end)`,
        })
        .from(variants)
        .where(and(eq(variants.productId, id), eq(variants.status, "active")))
        .get(),
      db.select({ id: categories.id, parentId: categories.parentId, name: categories.name }).from(categories),
      db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          orderStatus: orders.orderStatus,
          customerName: orders.customerName,
          placedAt: orders.placedAt,
          quantity: sql<number>`sum(${orderItems.quantity})`.mapWith(Number),
          amount: sql<number>`sum(${orderItems.quantity} * ${orderItems.unitPrice})`.mapWith(Number),
        })
        .from(orderItems)
        .innerJoin(variants, eq(variants.id, orderItems.variantId))
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(eq(variants.productId, id))
        .groupBy(orders.id)
        .orderBy(desc(orders.placedAt))
        .limit(8),
    ])
    const filled = fillDays(daily, now)
    const revenue = filled.reduce((sum, row) => sum + row.revenue, 0)
    const cost = totals && totals.costedRevenue > 0 ? totals.cost : null
    return c.json(
      {
        days: summaryDays,
        sold: {
          units: filled.reduce((sum, row) => sum + row.units, 0),
          revenue: fromPaisa(revenue),
          orders: totals?.orders ?? 0,
          cost: fromPaisaOrNull(cost),
          // Margin only over the lines whose cost was known when they sold.
          marginPercent: cost === null || !totals ? null : marginPercent(totals.costedRevenue, totals.cost),
        },
        daily: filled.map((row) => ({ ...row, revenue: fromPaisa(row.revenue) })),
        stock: { onHand: stock?.onHand ?? 0, retailValue: fromPaisa(stock?.retail ?? 0), costValue: fromPaisaOrNull(stock?.cost ?? null) },
        categoryTrail: categoryTrail(allCategories, product.categoryId),
        recentOrders: recent.map((row) => ({ ...row, amount: fromPaisa(row.amount) })),
      },
      200,
    )
  })
  .openapi(stockReconciliationRoute, async (c) => {
    const db = createDb(c.env.DB)
    const ledger = sql<number>`coalesce((select sum(delta) from stock_movements m where m.variant_id = variants.id), 0)`
    const rows = await db
      .select({
        variantId: variants.id,
        productId: products.id,
        sku: variants.sku,
        name: products.name,
        stockQuantity: variants.stockQuantity,
        ledgerSum: ledger.mapWith(Number),
      })
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .where(sql`${variants.stockQuantity} <> ${ledger}`)
      .orderBy(asc(products.name))
    return c.json({ mismatches: rows.map((row) => ({ ...row, difference: row.stockQuantity - row.ledgerSum })) }, 200)
  })
