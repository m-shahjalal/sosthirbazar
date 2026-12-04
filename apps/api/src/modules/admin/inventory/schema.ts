import { createRoute, z } from "@hono/zod-openapi"

import { variantStatuses } from "../../../database/schema"
import { errorResponse, errorSchema } from "../../../lib/http-schemas"
import { facetCountsSchema, facetParam, listParams } from "../../../lib/list"
import { takaAmount } from "../../../lib/money"
import { manualReasons, maxAdjustmentItems, maxNoteLength } from "./stock"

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

export const listRoute = createRoute({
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

export const lookupRoute = createRoute({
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

export const adjustRoute = createRoute({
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

export const stockInRoute = createRoute({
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
