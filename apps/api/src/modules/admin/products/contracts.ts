import { createRoute, z } from "@hono/zod-openapi"

import { errorResponse } from "../../../lib/http-schemas"
import { facetCountsSchema, listParams } from "../../../lib/list"
import { productBody, productDetailSchema, productListQuery, productRowSchema, storefrontBody } from "./schema"

export const listProductsRoute = createRoute({
  method: "get",
  path: "/products",
  tags: ["Admin"],
  request: { query: productListQuery },
  responses: {
    200: {
      description: "One page of products with price range, total stock and storefront state",
      content: {
        "application/json": {
          schema: z.object({
            products: z.array(productRowSchema),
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

export const getProductRoute = createRoute({
  method: "get",
  path: "/products/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: "Product with options, variants, attributes and images", content: { "application/json": { schema: z.object({ product: productDetailSchema }) } } },
    404: errorResponse("Product not found"),
  },
})

export const createProductRoute = createRoute({
  method: "post",
  path: "/products",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: productBody } } } },
  responses: {
    201: { description: "Product created", content: { "application/json": { schema: z.object({ id: z.string(), ok: z.boolean() }) } } },
    400: errorResponse("Invalid product or variants"),
    409: errorResponse("A SKU or barcode is taken"),
  },
})

export const replaceProductRoute = createRoute({
  method: "put",
  path: "/products/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }), body: { content: { "application/json": { schema: productBody } } } },
  responses: {
    200: { description: "Product saved", content: { "application/json": { schema: z.object({ id: z.string(), ok: z.boolean() }) } } },
    400: errorResponse("Invalid product or variants"),
    404: errorResponse("Product not found"),
    409: errorResponse("A SKU or barcode is taken"),
  },
})

export const patchProductRoute = createRoute({
  method: "patch",
  path: "/products/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            name: z.string().trim().min(1).max(200).optional(),
            categoryId: z.string().optional(),
            description: z.string().nullable().optional(),
            status: z.enum(["active", "draft", "archived"]).optional(),
            storefront: storefrontBody.optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "Product updated", content: { "application/json": { schema: z.object({ id: z.string(), ok: z.boolean() }) } } },
    400: errorResponse("Validation error"),
    404: errorResponse("Product not found"),
  },
})

export const deleteProductRoute = createRoute({
  method: "delete",
  path: "/products/{id}",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: { description: "Product deleted", content: { "application/json": { schema: z.object({ success: z.boolean(), id: z.string() }) } } },
    404: errorResponse("Product not found"),
    409: errorResponse("Orders use the product"),
  },
})

export const variantListRoute = createRoute({
  method: "get",
  path: "/variants",
  tags: ["Admin"],
  request: { query: z.object({ ...listParams, barcode: z.string().trim().max(64).optional() }) },
  responses: {
    200: {
      description: "Variants across products, searched by SKU, barcode or product name",
      content: {
        "application/json": {
          schema: z.object({
            rows: z.array(
              z.object({
                id: z.string(),
                productId: z.string(),
                productName: z.string(),
                sku: z.string(),
                barcode: z.string().nullable(),
                titleBn: z.string(),
                titleEn: z.string(),
                stockQuantity: z.number(),
                continueSelling: z.boolean(),
                status: z.string(),
              }),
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

export const stockMovementsRoute = createRoute({
  method: "get",
  path: "/products/{id}/stock-movements",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    query: z.object({
      variantId: z.string().optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(20),
    }),
  },
  responses: {
    200: {
      description: "The stock ledger of the product's variants, newest first",
      content: {
        "application/json": {
          schema: z.object({
            movements: z.array(
              z.object({
                id: z.string(),
                variantId: z.string(),
                sku: z.string(),
                titleBn: z.string(),
                titleEn: z.string(),
                delta: z.number(),
                reason: z.string(),
                note: z.string().nullable(),
                orderId: z.string().nullable(),
                orderNumber: z.string().nullable(),
                actorName: z.string().nullable(),
                createdAt: z.string(),
              }),
            ),
            total: z.number(),
            page: z.number(),
            pageSize: z.number(),
          }),
        },
      },
    },
    404: errorResponse("Product not found"),
  },
})

export const productSummaryRoute = createRoute({
  method: "get",
  path: "/products/{id}/summary",
  tags: ["Admin"],
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: {
      description: "Sales of the last 30 days, stock value, category trail and recent orders of a product, computed from orders and variants",
      content: {
        "application/json": {
          schema: z.object({
            days: z.number(),
            sold: z.object({ units: z.number(), revenue: z.number(), orders: z.number(), cost: z.number().nullable(), marginPercent: z.number().nullable() }),
            daily: z.array(z.object({ date: z.string(), units: z.number(), revenue: z.number() })),
            stock: z.object({ onHand: z.number(), retailValue: z.number(), costValue: z.number().nullable() }),
            categoryTrail: z.array(z.object({ id: z.string(), name: z.string() })),
            recentOrders: z.array(
              z.object({ id: z.string(), orderNumber: z.string(), orderStatus: z.string(), customerName: z.string(), quantity: z.number(), amount: z.number(), placedAt: z.string() }),
            ),
          }),
        },
      },
    },
    404: errorResponse("Product not found"),
  },
})

export const stockReconciliationRoute = createRoute({
  method: "get",
  path: "/stock/reconciliation",
  tags: ["Admin"],
  responses: {
    200: {
      description: "Variants whose stock_quantity differs from the sum of their ledger movements (empty when consistent)",
      content: {
        "application/json": {
          schema: z.object({
            mismatches: z.array(
              z.object({
                variantId: z.string(),
                productId: z.string(),
                sku: z.string(),
                name: z.string(),
                stockQuantity: z.number(),
                ledgerSum: z.number(),
                difference: z.number(),
              }),
            ),
          }),
        },
      },
    },
  },
})

// ─── Reading ───────────────────────────────────────────────────────────────
