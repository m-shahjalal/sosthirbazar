import type { BatchItem } from "drizzle-orm/batch"
import { OpenAPIHono } from "@hono/zod-openapi"
import { asc, count, eq, type SQL, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { rawBatchItem } from "../../../database/raw-batch"
import { products, variants } from "../../../database/schema"
import { AppError, BadRequestError } from "../../../lib/app-errors"
import { anyOf, csv, offsetOf, orderFrom, search, toCounts, whereExcept } from "../../../lib/list"
import { toPaisaOrNull } from "../../../lib/money"
import { type AdjustmentItem, adjustmentStatements, checkAdjustment, findShortages, stockInCostStatement } from "./stock"
import { nowIso } from "../../../lib/time"
import type { AppEnv } from "../../../lib/types"
import { levelSql, loadRows } from "./queries"
import { adjustRoute, listRoute, lookupRoute, stockInRoute } from "./schema"
import { adjustmentMessages, readStock, shortageError } from "./service"

export const inventoryRoutes = new OpenAPIHono<AppEnv>()
  .openapi(listRoute, async (c) => {
    const db = createDb(c.env.DB)
    const query = c.req.valid("query")
    const conditions = {
      q: search(query.q, [variants.sku, variants.barcode, products.name]),
      level: anyOf(levelSql, csv(query.level)),
      category: anyOf(products.categoryId, csv(query.category)),
      status: anyOf(variants.status, csv(query.status)),
    }
    const counted = (expression: SQL | typeof variants.status | typeof products.categoryId, skip: keyof typeof conditions) =>
      db
        .select({ value: sql<string>`${expression}`, count: count() })
        .from(variants)
        .innerJoin(products, eq(products.id, variants.productId))
        .where(whereExcept(conditions, skip))
        .groupBy(sql`1`)
    const [rows, [matching], [everything], level, category, status, summary] = await Promise.all([
      loadRows(db, whereExcept(conditions), {
        orderBy: orderFrom(query.sort, { name: products.name, sku: variants.sku, onHand: variants.stockQuantity, threshold: variants.lowStockThreshold }, [asc(products.name), asc(variants.position)]),
        limit: query.pageSize,
        offset: offsetOf(query.page, query.pageSize),
      }),
      db.select({ count: count() }).from(variants).innerJoin(products, eq(products.id, variants.productId)).where(whereExcept(conditions)),
      db.select({ count: count() }).from(variants),
      counted(levelSql, "level"),
      counted(products.categoryId, "category"),
      counted(variants.status, "status"),
      db
        .select({
          units: sql<number>`coalesce(sum(case when ${variants.stockQuantity} > 0 then ${variants.stockQuantity} end), 0)`.mapWith(Number),
          value: sql<number>`coalesce(sum(case when ${variants.stockQuantity} > 0 then ${variants.price} * ${variants.stockQuantity} end), 0) / 100.0`.mapWith(Number),
          low: sql<number>`coalesce(sum(case when ${levelSql} = 'low' then 1 else 0 end), 0)`.mapWith(Number),
          out: sql<number>`coalesce(sum(case when ${levelSql} = 'out' then 1 else 0 end), 0)`.mapWith(Number),
        })
        .from(variants)
        .where(eq(variants.status, "active"))
        .get(),
    ])
    return c.json(
      {
        rows,
        total: matching?.count ?? 0,
        all: everything?.count ?? 0,
        facets: { level: toCounts(level), category: toCounts(category), status: toCounts(status) },
        summary: { units: summary?.units ?? 0, value: summary?.value ?? 0, low: summary?.low ?? 0, out: summary?.out ?? 0 },
      },
      200,
    )
  })
  .openapi(lookupRoute, async (c) => {
    const db = createDb(c.env.DB)
    const needle = c.req.valid("query").barcode.trim().toLowerCase()
    const [row] = await loadRows(db, sql`lower(${variants.barcode}) = ${needle}`, { limit: 1 })
    if (!row) throw new AppError("No variant has that barcode", 404, "BARCODE_NOT_FOUND")
    return c.json({ row }, 200)
  })
  .openapi(adjustRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { reason, note, items } = c.req.valid("json")
    const problem = checkAdjustment(reason, items)
    if (problem) throw new BadRequestError(adjustmentMessages[problem.error], problem.error === "reason_sign" ? "REASON_SIGN" : problem.error.toUpperCase(), problem.index === undefined ? undefined : { index: problem.index })

    const ids = items.map((item) => item.variantId)
    const current = await readStock(db, ids)
    const missing = items.findIndex((item) => !current.has(item.variantId))
    if (missing >= 0) throw new AppError("Variant not found", 404, "NOT_FOUND", { index: missing })

    const list: AdjustmentItem[] = items
    const shortages = findShortages(list, current)
    if (shortages.length > 0) throw shortageError(shortages)

    const statements = adjustmentStatements({ items: list, reason, note: note || null, actorUserId: c.get("authUser")?.id ?? null, now: nowIso() })
    try {
      await db.batch(statements.map((statement) => rawBatchItem(c.env.DB, statement)) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
    } catch (error) {
      // Stock moved between the read and the write (the CHECK aborted the whole batch): diagnose from the data.
      const again = findShortages(list, await readStock(db, ids))
      if (again.length > 0) throw shortageError(again)
      throw error
    }
    const after = await readStock(db, ids)
    return c.json(
      {
        items: items.map((item) => {
          const onHand = after.get(item.variantId)?.onHand ?? 0
          const before = current.get(item.variantId)?.onHand ?? 0
          return { variantId: item.variantId, onHand, delta: item.delta ?? item.counted! - before }
        }),
      },
      200,
    )
  })
  .openapi(stockInRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { note, items } = c.req.valid("json")
    const list: AdjustmentItem[] = items.map((item) => ({ variantId: item.variantId, delta: item.quantity }))
    const problem = checkAdjustment("received", list)
    if (problem) throw new BadRequestError(adjustmentMessages[problem.error], problem.error === "reason_sign" ? "REASON_SIGN" : problem.error.toUpperCase(), problem.index === undefined ? undefined : { index: problem.index })
    const ids = items.map((item) => item.variantId)
    const current = await readStock(db, ids)
    const missing = items.findIndex((item) => !current.has(item.variantId))
    if (missing >= 0) throw new AppError("Variant not found", 404, "NOT_FOUND", { index: missing })
    const now = nowIso()
    const statements = adjustmentStatements({ items: list, reason: "received", note: note || null, actorUserId: c.get("authUser")?.id ?? null, now })
    if (items.some((item) => item.unitCost !== undefined && item.unitCost !== null)) {
      statements.push(stockInCostStatement(items.map((item) => ({ variantId: item.variantId, unitCost: toPaisaOrNull(item.unitCost) })), now))
    }
    await db.batch(statements.map((statement) => rawBatchItem(c.env.DB, statement)) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
    const after = await readStock(db, ids)
    return c.json({ items: items.map((item) => ({ variantId: item.variantId, onHand: after.get(item.variantId)?.onHand ?? 0, delta: item.quantity })) }, 200)
  })
