import { OpenAPIHono } from "@hono/zod-openapi"
import { asc, count, eq, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { units } from "../../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../../lib/app-errors"
import { anyOf, csv, offsetOf, orderFrom, search, toCounts, whereExcept } from "../../../lib/list"
import type { AppEnv } from "../../../lib/types"
import { baseTaken, unitColumns, unitUsage, unitUses } from "./units-queries"
import { createUnitRoute, deleteUnitRoute, listUnitsRoute, updateUnitRoute } from "./units-schema"

export const unitsRoutes = new OpenAPIHono<AppEnv>()
  .openapi(listUnitsRoute, async (c) => {
    const db = createDb(c.env.DB)
    const query = c.req.valid("query")
    const conditions = {
      q: search(query.q, [units.nameBn, units.nameEn, units.code, units.symbolEn]),
      dimension: anyOf(units.dimension, csv(query.dimension)),
    }
    const [rows, [matching], [everything], dimension] = await Promise.all([
      db
        .select({ ...unitColumns, usedBy: unitUses.mapWith(Number) })
        .from(units)
        .where(whereExcept(conditions))
        .orderBy(...orderFrom(query.sort, { name: units.nameEn, factor: units.factor, order: units.sortOrder }, [asc(units.sortOrder), asc(units.nameEn)]))
        .limit(query.pageSize)
        .offset(offsetOf(query.page, query.pageSize)),
      db.select({ count: count() }).from(units).where(whereExcept(conditions)),
      db.select({ count: count() }).from(units),
      db.select({ value: units.dimension, count: count() }).from(units).where(whereExcept(conditions, "dimension")).groupBy(units.dimension),
    ])
    return c.json({ rows, total: matching?.count ?? 0, all: everything?.count ?? 0, facets: { dimension: toCounts(dimension) } }, 200)
  })
  .openapi(createUnitRoute, async (c) => {
    const db = createDb(c.env.DB)
    const body = c.req.valid("json")
    if (await db.select({ id: units.id }).from(units).where(eq(units.code, body.code)).get()) {
      throw new ConflictError(`A unit with the code "${body.code}" already exists`, "CODE_TAKEN")
    }
    if (body.factor === 1 && (await baseTaken(db, body.dimension))) {
      throw new BadRequestError("This dimension already has a base unit (factor 1)", "BASE_EXISTS")
    }
    const last = await db.select({ n: sql<number>`coalesce(max(${units.sortOrder}), -1)` }).from(units).get()
    const id = `unit-${body.code}`
    await db.insert(units).values({ id, ...body, sortOrder: (last?.n ?? -1) + 1 })
    return c.json({ id, ok: true }, 201)
  })
  .openapi(updateUnitRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const body = c.req.valid("json")
    const unit = await db.select().from(units).where(eq(units.id, id)).get()
    if (!unit) throw new NotFoundError("Unit not found")
    const usedBy = await unitUsage(db, id)
    const factorChanges = body.factor !== undefined && body.factor !== unit.factor
    const dimensionChanges = body.dimension !== undefined && body.dimension !== unit.dimension
    if (usedBy > 0 && (factorChanges || dimensionChanges)) {
      throw new ConflictError(`${usedBy} variants use this unit, so its factor and dimension cannot change`, "IN_USE", { usedBy })
    }
    if (body.code !== undefined && body.code !== unit.code) throw new BadRequestError("The code cannot change", "CODE_FIXED")
    const dimension = body.dimension ?? unit.dimension
    const factor = body.factor ?? unit.factor
    if (factor === 1 && (factorChanges || dimensionChanges) && (await baseTaken(db, dimension, id))) {
      throw new BadRequestError("This dimension already has a base unit (factor 1)", "BASE_EXISTS")
    }
    if (unit.factor === 1 && (factor !== 1 || dimension !== unit.dimension)) {
      throw new BadRequestError("A dimension keeps exactly one base unit (factor 1)", "BASE_REQUIRED")
    }
    const { code: _code, ...changes } = body
    await db.update(units).set(changes).where(eq(units.id, id))
    return c.json({ id, ok: true }, 200)
  })
  .openapi(deleteUnitRoute, async (c) => {
    const db = createDb(c.env.DB)
    const { id } = c.req.valid("param")
    const unit = await db.select({ id: units.id, factor: units.factor }).from(units).where(eq(units.id, id)).get()
    if (!unit) throw new NotFoundError("Unit not found")
    const usedBy = await unitUsage(db, id)
    if (usedBy > 0) throw new ConflictError(`${usedBy} variants use this unit and it cannot be deleted`, "IN_USE", { usedBy })
    if (unit.factor === 1) throw new BadRequestError("A dimension keeps exactly one base unit (factor 1)", "BASE_REQUIRED")
    await db.delete(units).where(eq(units.id, id))
    return c.json({ id, ok: true }, 200)
  })
