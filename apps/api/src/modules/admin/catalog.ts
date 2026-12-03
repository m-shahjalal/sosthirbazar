import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm"
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"

import { createDb, type Db } from "../../database/client"
import {
  attributes,
  attributeValues,
  optionValues,
  options,
  unitDimensions,
  units,
  unitStatuses,
  variants,
} from "../../database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-errors"
import { anyOf, csv, facetCountsSchema, facetParam, listParams, offsetOf, orderFrom, search, toCounts, whereExcept } from "../../lib/list"
import type { AppEnv } from "../../lib/types"

/**
 * Settings libraries of the catalog: units of measure, variant options and descriptive attributes.
 * Permission `settings` (owner writes, staff reads) through the /admin/settings path segment.
 */

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: errorSchema } } })
const okSchema = z.object({ id: z.string(), ok: z.boolean() })
const idParam = z.object({ id: z.string() })

// ─── Units ─────────────────────────────────────────────────────────────────

const unitSchema = z.object({
  id: z.string(),
  dimension: z.enum(unitDimensions),
  code: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  symbolBn: z.string(),
  symbolEn: z.string(),
  factor: z.number(),
  status: z.enum(unitStatuses),
  sortOrder: z.number(),
  usedBy: z.number(),
})

const unitBody = z.object({
  dimension: z.enum(unitDimensions),
  code: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .regex(/^[a-z0-9][a-z0-9-]*$/, "Use lower case letters, digits and dashes"),
  nameBn: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().min(1).max(60),
  symbolBn: z.string().trim().min(1).max(20),
  symbolEn: z.string().trim().min(1).max(20),
  factor: z.number().int().min(1).max(1_000_000_000),
  status: z.enum(unitStatuses).default("active"),
})

const unitUses = sql<number>`(select count(*) from variants where variants.unit_id = units.id)`

const listUnitsRoute = createRoute({
  method: "get",
  path: "/settings/units",
  tags: ["Admin"],
  request: { query: z.object({ ...listParams, dimension: facetParam("Dimensions, comma separated") }) },
  responses: {
    200: {
      description: "Units of measure with the number of variants using each",
      content: {
        "application/json": {
          schema: z.object({ rows: z.array(unitSchema), total: z.number(), all: z.number(), facets: facetCountsSchema }),
        },
      },
    },
  },
})

const createUnitRoute = createRoute({
  method: "post",
  path: "/settings/units",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: unitBody } } } },
  responses: {
    201: { description: "Unit created", content: { "application/json": { schema: okSchema } } },
    400: errorResponse("Invalid unit"),
    409: errorResponse("The code is taken"),
  },
})

const updateUnitRoute = createRoute({
  method: "patch",
  path: "/settings/units/{id}",
  tags: ["Admin"],
  request: { params: idParam, body: { content: { "application/json": { schema: unitBody.partial() } } } },
  responses: {
    200: { description: "Unit updated", content: { "application/json": { schema: okSchema } } },
    400: errorResponse("Invalid unit"),
    404: errorResponse("Unit not found"),
    409: errorResponse("Variants use the unit, so its factor and dimension cannot change"),
  },
})

const deleteUnitRoute = createRoute({
  method: "delete",
  path: "/settings/units/{id}",
  tags: ["Admin"],
  request: { params: idParam },
  responses: {
    200: { description: "Unit deleted", content: { "application/json": { schema: okSchema } } },
    404: errorResponse("Unit not found"),
    409: errorResponse("Variants use the unit"),
  },
})

async function unitUsage(db: Db, id: string): Promise<number> {
  const row = await db.select({ n: count() }).from(variants).where(eq(variants.unitId, id)).get()
  return row?.n ?? 0
}

/** A dimension has at most one base unit (factor 1); the index enforces it, this gives the message. */
async function baseTaken(db: Db, dimension: string, exceptId?: string) {
  const row = await db
    .select({ id: units.id })
    .from(units)
    .where(and(eq(units.dimension, dimension as (typeof unitDimensions)[number]), eq(units.factor, 1), exceptId ? ne(units.id, exceptId) : undefined))
    .get()
  return Boolean(row)
}

// ─── Options and attributes (same shape: a library entry with ordered values) ────────────────

const valueSchema = z.object({
  id: z.string(),
  labelBn: z.string(),
  labelEn: z.string(),
  sortOrder: z.number(),
  usedBy: z.number(),
})
const libraryRowSchema = z.object({
  id: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  sortOrder: z.number(),
  isFilter: z.boolean().optional(),
  usedBy: z.number(),
  values: z.array(valueSchema),
})
const valueBody = z.object({ labelBn: z.string().trim().min(1).max(60), labelEn: z.string().trim().min(1).max(60) })
const nameBody = z.object({ nameBn: z.string().trim().min(1).max(60), nameEn: z.string().trim().min(1).max(60) })

type LibraryConfig = {
  /** URL segment under /admin/settings and the noun in messages. */
  path: "options" | "attributes"
  noun: string
  table: typeof options
  valueTable: typeof optionValues
  /** The value table's column that points at the library entry. */
  ownerColumn: SQLiteColumn
  ownerKey: "optionId" | "attributeId"
  /** SQL counting the products (or variants) that use a library entry, and a value. */
  entryUses: ReturnType<typeof sql<number>>
  valueUses: ReturnType<typeof sql<number>>
  isFilter: boolean
}

const optionConfig: LibraryConfig = {
  path: "options",
  noun: "option",
  table: options,
  valueTable: optionValues,
  ownerColumn: optionValues.optionId,
  ownerKey: "optionId",
  entryUses: sql<number>`(select count(*) from product_options where product_options.option_id = options.id)`,
  valueUses: sql<number>`(select count(*) from variant_option_values where variant_option_values.option_value_id = option_values.id)`,
  isFilter: false,
}

const attributeConfig: LibraryConfig = {
  path: "attributes",
  noun: "attribute",
  table: attributes as unknown as typeof options,
  valueTable: attributeValues as unknown as typeof optionValues,
  ownerColumn: attributeValues.attributeId,
  ownerKey: "attributeId",
  entryUses: sql<number>`(select count(*) from product_attribute_values where product_attribute_values.attribute_id = attributes.id)`,
  valueUses: sql<number>`(select count(*) from product_attribute_values where product_attribute_values.attribute_value_id = attribute_values.id)`,
  isFilter: true,
}

function libraryRoutes(cfg: LibraryConfig) {
  const base = `/settings/${cfg.path}`
  const entryBody = cfg.isFilter ? nameBody.extend({ isFilter: z.boolean().default(false), values: z.array(valueBody).max(200).default([]) }) : nameBody.extend({ values: z.array(valueBody).max(200).default([]) })
  const entryPatch = cfg.isFilter ? nameBody.extend({ isFilter: z.boolean(), sortOrder: z.number().int() }).partial() : nameBody.extend({ sortOrder: z.number().int() }).partial()
  const valuePatch = valueBody.extend({ sortOrder: z.number().int() }).partial()
  const tag = ["Admin"]

  const list = createRoute({
    method: "get",
    path: base,
    tags: tag,
    request: { query: z.object({ ...listParams, ...(cfg.isFilter ? { filter: facetParam("Storefront filter: yes, no") } : {}) }) },
    responses: {
      200: {
        description: `Library of ${cfg.path} with their values`,
        content: {
          "application/json": {
            schema: z.object({ rows: z.array(libraryRowSchema), total: z.number(), all: z.number(), facets: facetCountsSchema }),
          },
        },
      },
    },
  })
  const create = createRoute({
    method: "post",
    path: base,
    tags: tag,
    request: { body: { content: { "application/json": { schema: entryBody } } } },
    responses: { 201: { description: "Created", content: { "application/json": { schema: okSchema } } }, 409: errorResponse("The name is taken") },
  })
  const patch = createRoute({
    method: "patch",
    path: `${base}/{id}`,
    tags: tag,
    request: { params: idParam, body: { content: { "application/json": { schema: entryPatch } } } },
    responses: { 200: { description: "Updated", content: { "application/json": { schema: okSchema } } }, 404: errorResponse("Not found"), 409: errorResponse("The name is taken") },
  })
  const remove = createRoute({
    method: "delete",
    path: `${base}/{id}`,
    tags: tag,
    request: { params: idParam },
    responses: { 200: { description: "Deleted", content: { "application/json": { schema: okSchema } } }, 404: errorResponse("Not found"), 409: errorResponse("In use") },
  })
  const addValue = createRoute({
    method: "post",
    path: `${base}/{id}/values`,
    tags: tag,
    request: { params: idParam, body: { content: { "application/json": { schema: valueBody } } } },
    responses: { 201: { description: "Value added", content: { "application/json": { schema: okSchema } } }, 404: errorResponse("Not found"), 409: errorResponse("The value exists") },
  })
  const patchValue = createRoute({
    method: "patch",
    path: `${base}/{id}/values/{valueId}`,
    tags: tag,
    request: { params: z.object({ id: z.string(), valueId: z.string() }), body: { content: { "application/json": { schema: valuePatch } } } },
    responses: { 200: { description: "Updated", content: { "application/json": { schema: okSchema } } }, 404: errorResponse("Not found"), 409: errorResponse("The value exists") },
  })
  const removeValue = createRoute({
    method: "delete",
    path: `${base}/{id}/values/{valueId}`,
    tags: tag,
    request: { params: z.object({ id: z.string(), valueId: z.string() }) },
    responses: { 200: { description: "Deleted", content: { "application/json": { schema: okSchema } } }, 404: errorResponse("Not found"), 409: errorResponse("In use") },
  })

  const table = cfg.table
  const valueTable = cfg.valueTable
  const filterCol = (cfg.isFilter ? (attributes.isFilter as SQLiteColumn) : null) as SQLiteColumn | null

  async function nameTaken(db: Db, nameEn: string, exceptId?: string) {
    const row = await db
      .select({ id: table.id })
      .from(table as SQLiteTable as typeof options)
      .where(and(sql`lower(${table.nameEn}) = ${nameEn.toLowerCase()}`, exceptId ? ne(table.id, exceptId) : undefined))
      .get()
    return Boolean(row)
  }
  async function labelTaken(db: Db, ownerId: string, labelEn: string, exceptId?: string) {
    const row = await db
      .select({ id: valueTable.id })
      .from(valueTable as SQLiteTable as typeof optionValues)
      .where(and(eq(cfg.ownerColumn, ownerId), sql`lower(${valueTable.labelEn}) = ${labelEn.toLowerCase()}`, exceptId ? ne(valueTable.id, exceptId) : undefined))
      .get()
    return Boolean(row)
  }
  async function exists(db: Db, id: string) {
    return Boolean(await db.select({ id: table.id }).from(table as SQLiteTable as typeof options).where(eq(table.id, id)).get())
  }
  async function nextSort(db: Db, ownerId?: string) {
    const row = ownerId
      ? await db.select({ n: sql<number>`coalesce(max(${valueTable.sortOrder}), -1)` }).from(valueTable as SQLiteTable as typeof optionValues).where(eq(cfg.ownerColumn, ownerId)).get()
      : await db.select({ n: sql<number>`coalesce(max(${table.sortOrder}), -1)` }).from(table as SQLiteTable as typeof options).get()
    return (row?.n ?? -1) + 1
  }

  return new OpenAPIHono<AppEnv>()
    .openapi(list, async (c) => {
      const db = createDb(c.env.DB)
      const query = c.req.valid("query") as { page: number; pageSize: number; sort?: string; q?: string; filter?: string }
      const matchingValue = sql`${table.id} in (select ${cfg.ownerColumn} from ${valueTable} where instr(lower(${valueTable.labelEn}), ${(query.q ?? "").toLowerCase()}) > 0 or instr(lower(${valueTable.labelBn}), ${(query.q ?? "").toLowerCase()}) > 0)`
      const needle = query.q?.trim()
      const conditions = {
        q: needle ? sql`(${search(needle, [table.nameBn, table.nameEn])} or ${matchingValue})` : undefined,
        filter: filterCol ? anyOf(sql`case when ${filterCol} then 'yes' else 'no' end`, csv(query.filter)) : undefined,
      }
      const selectEntries = (where: ReturnType<typeof whereExcept>) =>
        db
          .select({
            id: table.id,
            nameBn: table.nameBn,
            nameEn: table.nameEn,
            sortOrder: table.sortOrder,
            ...(filterCol ? { isFilter: filterCol } : {}),
            usedBy: cfg.entryUses.mapWith(Number),
          })
          .from(table as SQLiteTable as typeof options)
          .where(where)
      const [rows, [matching], [everything], facet] = await Promise.all([
        selectEntries(whereExcept(conditions))
          .orderBy(...orderFrom(query.sort, { name: table.nameEn, order: table.sortOrder }, [asc(table.sortOrder), asc(table.nameEn)]))
          .limit(query.pageSize)
          .offset(offsetOf(query.page, query.pageSize)),
        db.select({ count: count() }).from(table as SQLiteTable as typeof options).where(whereExcept(conditions)),
        db.select({ count: count() }).from(table as SQLiteTable as typeof options),
        filterCol
          ? db
              .select({ value: sql<string>`case when ${filterCol} then 'yes' else 'no' end`, count: count() })
              .from(table as SQLiteTable as typeof options)
              .where(whereExcept(conditions, "filter"))
              .groupBy(sql`1`)
          : Promise.resolve([]),
      ])
      const ids = rows.map((row) => row.id)
      const values = ids.length
        ? await db
            .select({
              id: valueTable.id,
              ownerId: cfg.ownerColumn,
              labelBn: valueTable.labelBn,
              labelEn: valueTable.labelEn,
              sortOrder: valueTable.sortOrder,
              usedBy: cfg.valueUses.mapWith(Number),
            })
            .from(valueTable as SQLiteTable as typeof optionValues)
            .where(inArray(cfg.ownerColumn, ids))
            .orderBy(asc(valueTable.sortOrder), asc(valueTable.labelEn))
        : []
      return c.json(
        {
          rows: rows.map((row) => ({
            ...row,
            isFilter: filterCol ? Boolean((row as { isFilter?: unknown }).isFilter) : undefined,
            values: values.filter((value) => value.ownerId === row.id).map(({ ownerId: _owner, ...value }) => value),
          })),
          total: matching?.count ?? 0,
          all: everything?.count ?? 0,
          facets: filterCol ? { filter: toCounts(facet) } : {},
        },
        200,
      )
    })
    .openapi(create, async (c) => {
      const db = createDb(c.env.DB)
      const body = c.req.valid("json")
      if (await nameTaken(db, body.nameEn)) throw new ConflictError(`An ${cfg.noun} named "${body.nameEn}" already exists`, "NAME_TAKEN")
      const labels = new Set<string>()
      for (const value of body.values) {
        const key = value.labelEn.toLowerCase()
        if (labels.has(key)) throw new BadRequestError(`"${value.labelEn}" is listed twice`, "VALUE_DUPLICATE")
        labels.add(key)
      }
      const id = `${cfg.noun.slice(0, 3)}-${crypto.randomUUID().slice(0, 8)}`
      const sort = await nextSort(db)
      await db.batch([
        db.insert(table as SQLiteTable as typeof options).values({
          id,
          nameBn: body.nameBn,
          nameEn: body.nameEn,
          sortOrder: sort,
          ...(cfg.isFilter ? { isFilter: (body as { isFilter?: boolean }).isFilter ?? false } : {}),
        } as typeof options.$inferInsert),
        ...body.values.map((value, index) =>
          db.insert(valueTable as SQLiteTable as typeof optionValues).values({
            id: crypto.randomUUID(),
            [cfg.ownerKey]: id,
            labelBn: value.labelBn,
            labelEn: value.labelEn,
            sortOrder: index,
          } as typeof optionValues.$inferInsert),
        ),
      ])
      return c.json({ id, ok: true }, 201)
    })
    .openapi(patch, async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      const body = c.req.valid("json") as { nameBn?: string; nameEn?: string; sortOrder?: number; isFilter?: boolean }
      if (!(await exists(db, id))) throw new NotFoundError(`${cfg.noun} not found`)
      if (body.nameEn && (await nameTaken(db, body.nameEn, id))) throw new ConflictError(`An ${cfg.noun} named "${body.nameEn}" already exists`, "NAME_TAKEN")
      await db
        .update(table as SQLiteTable as typeof options)
        .set({ nameBn: body.nameBn, nameEn: body.nameEn, sortOrder: body.sortOrder, ...(cfg.isFilter ? { isFilter: body.isFilter } : {}) } as Partial<typeof options.$inferInsert>)
        .where(eq(table.id, id))
      return c.json({ id, ok: true }, 200)
    })
    .openapi(remove, async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      if (!(await exists(db, id))) throw new NotFoundError(`${cfg.noun} not found`)
      const used = await db.select({ n: cfg.entryUses.mapWith(Number) }).from(table as SQLiteTable as typeof options).where(eq(table.id, id)).get()
      const valuesUsed = await db
        .select({ n: count() })
        .from(valueTable as SQLiteTable as typeof optionValues)
        .where(and(eq(cfg.ownerColumn, id), sql`${cfg.valueUses} > 0`))
        .get()
      if ((used?.n ?? 0) > 0 || (valuesUsed?.n ?? 0) > 0) {
        throw new ConflictError(`This ${cfg.noun} is used by ${used?.n ?? 0} products and cannot be deleted`, "IN_USE", { usedBy: used?.n ?? 0 })
      }
      // Values go first: the key from a value to its owner is RESTRICT.
      await db.batch([db.delete(valueTable as SQLiteTable as typeof optionValues).where(eq(cfg.ownerColumn, id)), db.delete(table as SQLiteTable as typeof options).where(eq(table.id, id))])
      return c.json({ id, ok: true }, 200)
    })
    .openapi(addValue, async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      const body = c.req.valid("json")
      if (!(await exists(db, id))) throw new NotFoundError(`${cfg.noun} not found`)
      if (await labelTaken(db, id, body.labelEn)) throw new ConflictError(`"${body.labelEn}" already exists`, "VALUE_DUPLICATE")
      const valueId = crypto.randomUUID()
      await db.insert(valueTable as SQLiteTable as typeof optionValues).values({
        id: valueId,
        [cfg.ownerKey]: id,
        labelBn: body.labelBn,
        labelEn: body.labelEn,
        sortOrder: await nextSort(db, id),
      } as typeof optionValues.$inferInsert)
      return c.json({ id: valueId, ok: true }, 201)
    })
    .openapi(patchValue, async (c) => {
      const db = createDb(c.env.DB)
      const { id, valueId } = c.req.valid("param")
      const body = c.req.valid("json")
      const value = await db
        .select({ id: valueTable.id })
        .from(valueTable as SQLiteTable as typeof optionValues)
        .where(and(eq(valueTable.id, valueId), eq(cfg.ownerColumn, id)))
        .get()
      if (!value) throw new NotFoundError("Value not found")
      if (body.labelEn && (await labelTaken(db, id, body.labelEn, valueId))) throw new ConflictError(`"${body.labelEn}" already exists`, "VALUE_DUPLICATE")
      await db
        .update(valueTable as SQLiteTable as typeof optionValues)
        .set({ labelBn: body.labelBn, labelEn: body.labelEn, sortOrder: body.sortOrder })
        .where(eq(valueTable.id, valueId))
      return c.json({ id: valueId, ok: true }, 200)
    })
    .openapi(removeValue, async (c) => {
      const db = createDb(c.env.DB)
      const { id, valueId } = c.req.valid("param")
      const value = await db
        .select({ id: valueTable.id, usedBy: cfg.valueUses.mapWith(Number) })
        .from(valueTable as SQLiteTable as typeof optionValues)
        .where(and(eq(valueTable.id, valueId), eq(cfg.ownerColumn, id)))
        .get()
      if (!value) throw new NotFoundError("Value not found")
      if (value.usedBy > 0) throw new ConflictError(`This value is used by ${value.usedBy} ${cfg.path === "options" ? "variants" : "products"} and cannot be deleted`, "IN_USE", { usedBy: value.usedBy })
      await db.delete(valueTable as SQLiteTable as typeof optionValues).where(eq(valueTable.id, valueId))
      return c.json({ id: valueId, ok: true }, 200)
    })
}

export const catalogModule = new OpenAPIHono<AppEnv>()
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
  .route("/", libraryRoutes(optionConfig))
  .route("/", libraryRoutes(attributeConfig))

const unitColumns = {
  id: units.id,
  dimension: units.dimension,
  code: units.code,
  nameBn: units.nameBn,
  nameEn: units.nameEn,
  symbolBn: units.symbolBn,
  symbolEn: units.symbolEn,
  factor: units.factor,
  status: units.status,
  sortOrder: units.sortOrder,
}
