import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { asc, count, eq, inArray, type SQL, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import { createDb, type Db } from "../../database/client"
import { rawBatchItem } from "../../database/raw-batch"
import { categories, products, variants, variantStatuses } from "../../database/schema"
import { AppError, BadRequestError, ConflictError } from "../../lib/app-errors"
import { fromPaisa, takaAmount, toPaisaOrNull } from "../../lib/money"
import { anyOf, csv, facetCountsSchema, facetParam, listParams, offsetOf, orderFrom, search, toCounts, whereExcept } from "../../lib/list"
import {
  type AdjustmentError,
  type AdjustmentItem,
  adjustmentStatements,
  checkAdjustment,
  findShortages,
  manualReasons,
  maxAdjustmentItems,
  maxNoteLength,
  stockInCostStatement,
} from "../../lib/stock"
import { nowIso } from "../../lib/time"
import type { AppEnv } from "../../lib/types"
import { loadVariantTitles, variantLevelSql } from "../../lib/variants"

/**
 * Stock by variant: the Inventory list, barcode lookup and the one endpoint that changes stock by hand
 * (single variant or bulk, always with a reason, always atomic). Permission `product` through the
 * /admin/inventory path segment (see auth/permissions.ts).
 */

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: errorSchema } } })

const levelSql = variantLevelSql(variants.stockQuantity, variants.lowStockThreshold)

const rowSchema = z.object({
  variantId: z.string(),
  productId: z.string(),
  productName: z.string(),
  titleBn: z.string(),
  titleEn: z.string(),
  sku: z.string(),
  barcode: z.string().nullable(),
  categoryName: z.string(),
  onHand: z.number(),
  /** Selling price in taka, for the phone order and line edit pickers. */
  price: z.number(),
  lowStockThreshold: z.number(),
  continueSelling: z.boolean(),
  level: z.enum(["in", "low", "out"]),
  status: z.enum(variantStatuses),
})

const listQuery = z.object({
  ...listParams,
  level: facetParam("Stock levels: in, low, out"),
  category: facetParam("Category ids, comma separated"),
  status: facetParam("Variant statuses: active, archived"),
})

const listRoute = createRoute({
  method: "get",
  path: "/inventory",
  tags: ["Admin"],
  request: { query: listQuery },
  responses: {
    200: {
      description: "One page of variants with on hand, threshold and level",
      content: {
        "application/json": {
          schema: z.object({
            rows: z.array(rowSchema),
            total: z.number(),
            all: z.number(),
            facets: facetCountsSchema,
            summary: z.object({ units: z.number(), value: z.number(), low: z.number(), out: z.number() }),
          }),
        },
      },
    },
  },
})

const lookupRoute = createRoute({
  method: "get",
  path: "/inventory/lookup",
  tags: ["Admin"],
  request: { query: z.object({ barcode: z.string().trim().min(1).max(100) }) },
  responses: {
    200: { description: "The variant with that barcode", content: { "application/json": { schema: z.object({ row: rowSchema }) } } },
    404: errorResponse("No variant has that barcode (code BARCODE_NOT_FOUND)"),
  },
})

const adjustBody = z.object({
  reason: z.enum(manualReasons),
  note: z.string().trim().max(maxNoteLength).optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1).max(64),
        delta: z.number().int().min(-10_000_000).max(10_000_000).optional(),
        counted: z.number().int().min(0).max(10_000_000).optional(),
      }),
    )
    .min(1)
    .max(maxAdjustmentItems),
})

const adjustRoute = createRoute({
  method: "post",
  path: "/inventory/adjustments",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: adjustBody } } } },
  responses: {
    200: {
      description: "Applied; every variant's new on hand",
      content: { "application/json": { schema: z.object({ items: z.array(z.object({ variantId: z.string(), onHand: z.number(), delta: z.number() })) }) } },
    },
    400: errorResponse("Missing or wrong reason, sign or shape"),
    404: errorResponse("A variant does not exist"),
    409: {
      description: "A result would be below zero; nothing was changed",
      content: { "application/json": { schema: errorSchema.extend({ shortages: z.array(z.object({ variantId: z.string(), onHand: z.number() })) }) } },
    },
  },
})

const stockInBody = z.object({
  note: z.string().trim().max(maxNoteLength).optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1).max(64),
        quantity: z.number().int().min(1).max(10_000_000),
        /** Cost per item (taka). When given it becomes the variant's cost; items without one keep theirs. */
        unitCost: takaAmount.nullish(),
      }),
    )
    .min(1)
    .max(maxAdjustmentItems),
})

const stockInRoute = createRoute({
  method: "post",
  path: "/inventory/stock-in",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: stockInBody } } } },
  responses: {
    200: {
      description: "Received; every variant's new on hand",
      content: { "application/json": { schema: z.object({ items: z.array(z.object({ variantId: z.string(), onHand: z.number(), delta: z.number() })) }) } },
    },
    400: errorResponse("Bad shape"),
    404: errorResponse("A variant does not exist"),
  },
})

const adjustmentMessages: Record<AdjustmentError, string> = {
  empty: "Add at least one variant",
  too_many: `At most ${maxAdjustmentItems} variants per adjustment`,
  duplicate_variant: "A variant appears twice",
  item_shape: "Each item needs a change, or a counted quantity with the reason count",
  counted_needs_count: "A counted quantity needs the reason count",
  zero_delta: "A change cannot be 0",
  reason_sign: "The sign of the change does not fit the reason",
}

async function loadRows(db: Db, where: SQL | undefined, options: { orderBy?: SQL[]; limit?: number; offset?: number } = {}) {
  const query = db
    .select({
      variantId: variants.id,
      productId: variants.productId,
      productName: products.name,
      sku: variants.sku,
      barcode: variants.barcode,
      categoryName: categories.name,
      onHand: variants.stockQuantity,
      price: variants.price,
      lowStockThreshold: variants.lowStockThreshold,
      continueSelling: variants.continueSelling,
      level: levelSql,
      status: variants.status,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(where)
    .orderBy(...(options.orderBy ?? [asc(products.name), asc(variants.position)]))
  const rows = options.limit === undefined ? await query : await query.limit(options.limit).offset(options.offset ?? 0)
  const titles = await loadVariantTitles(db, rows.map((row) => row.variantId))
  return rows.map((row) => ({ ...row, price: fromPaisa(row.price), titleBn: titles.get(row.variantId)?.bn ?? "", titleEn: titles.get(row.variantId)?.en ?? "" }))
}

export const inventoryModule = new OpenAPIHono<AppEnv>()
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

function shortageError(shortages: { variantId: string; onHand: number }[]) {
  return new ConflictError("That change would take stock below zero", "STOCK_BELOW_ZERO", { shortages })
}

async function readStock(db: Db, ids: readonly string[]) {
  const map = new Map<string, { onHand: number; continueSelling: boolean }>()
  for (let start = 0; start < ids.length; start += 90) {
    const rows = await db
      .select({ id: variants.id, onHand: variants.stockQuantity, continueSelling: variants.continueSelling })
      .from(variants)
      .where(inArray(variants.id, ids.slice(start, start + 90)))
    for (const row of rows) map.set(row.id, { onHand: row.onHand, continueSelling: row.continueSelling })
  }
  return map
}
