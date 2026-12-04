import { OpenAPIHono } from "@hono/zod-openapi"
import { and, count, desc, eq, isNull, ne, type SQL, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { discounts } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import { discountUsageSql, effectiveDiscountStatus } from "./evaluate"
import { anyOf, csv, offsetOf, orderFrom, toCounts, whereExcept } from "../../../lib/list"
import { toPaisa, toPaisaOrNull } from "../../../lib/money"
import { nowIso } from "../../../lib/time"
import type { AppEnv } from "../../../lib/types"
import { searchDiscounts } from "./queries"
import { deleteDiscountsByIdRoute, getDiscountsRoute, patchDiscountsByIdRoute, postDiscountsRoute } from "./schema"
import { discountRulesError, discountShapeError, type DiscountStatus, discountToTaka, discountValueFromStored, discountValueToStored } from "./service"

export const discountsRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getDiscountsRoute, async (c) => {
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
    })
  .openapi(postDiscountsRoute, async (c) => {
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
    })
  .openapi(patchDiscountsByIdRoute, async (c) => {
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
    })
  .openapi(deleteDiscountsByIdRoute, async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      // Soft delete: orders keep pointing at the discount, so the code they used stays reachable.
      const now = nowIso()
      await db
        .update(discounts)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(discounts.id, id), isNull(discounts.deletedAt)))
      return c.json({ id, ok: true }, 200)
    })
