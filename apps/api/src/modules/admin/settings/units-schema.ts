import { createRoute, z } from "@hono/zod-openapi"

import { unitDimensions, unitStatuses } from "../../../database/schema"
import { errorResponse, idParam, okSchema } from "../../../lib/http-schemas"
import { facetCountsSchema, facetParam, listParams } from "../../../lib/list"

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

export const listUnitsRoute = createRoute({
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

export const createUnitRoute = createRoute({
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

export const updateUnitRoute = createRoute({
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

export const deleteUnitRoute = createRoute({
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
