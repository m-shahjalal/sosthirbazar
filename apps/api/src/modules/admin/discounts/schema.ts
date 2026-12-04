import { createRoute, z } from "@hono/zod-openapi"

import { discountStatuses } from "../../../database/schema"
import { facetCountsSchema, facetParam, listParams } from "../../../lib/list"
import { takaAmount, takaPositive } from "../../../lib/money"
import { dateOnly } from "./service"

export const getDiscountsRoute = createRoute({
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
})

export const postDiscountsRoute = createRoute({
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
})

export const patchDiscountsByIdRoute = createRoute({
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
})

export const deleteDiscountsByIdRoute = createRoute({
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
})
