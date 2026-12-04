import { createRoute, z } from "@hono/zod-openapi"

import { errorResponse, idParam, json } from "../../../lib/http-schemas"
import { collectionInput } from "./service"

const collectionSchema = z.object({
  id: z.string(),
  slug: z.string(),
  titleBn: z.string(),
  titleEn: z.string().nullable(),
  descriptionBn: z.string().nullable(),
  descriptionEn: z.string().nullable(),
  type: z.enum(["featured", "seasonal", "manual"]),
  shuffle: z.boolean(),
  showOnHome: z.boolean(),
  status: z.enum(["draft", "active"]),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  sortOrder: z.number(),
  productCount: z.number(),
  visibleNow: z.boolean(),
})

const collectionProduct = z.object({ id: z.string(), name: z.string(), imageUrl: z.string().nullable(), categoryName: z.string() })

export const getCollectionsRoute = createRoute({ method: "get", path: "/collections", tags: ["Admin"], responses: { 200: json("Collections in display order", z.object({ rows: z.array(collectionSchema) })) } })

export const putCollectionsOrderRoute = createRoute({
  method: "put",
  path: "/collections/order",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: z.object({ ids: z.array(z.string()) }) } } } },
  responses: { 200: json("Reordered", z.object({ rows: z.array(collectionSchema) })), 409: errorResponse("COLLECTIONS_STALE") },
})

export const postCollectionsRoute = createRoute({
  method: "post",
  path: "/collections",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: collectionInput } } } },
  responses: { 201: json("Created", collectionSchema), 409: errorResponse("COLLECTION_SLUG_TAKEN") },
})

export const patchCollectionsByIdRoute = createRoute({
  method: "patch",
  path: "/collections/{id}",
  tags: ["Admin"],
  request: { params: idParam, body: { content: { "application/json": { schema: collectionInput.partial() } } } },
  responses: { 200: json("Saved", collectionSchema), 404: errorResponse("Not found") },
})

export const deleteCollectionsByIdRoute = createRoute({
  method: "delete",
  path: "/collections/{id}",
  tags: ["Admin"],
  request: { params: idParam },
  responses: { 200: json("Deleted", z.object({ ok: z.boolean() })), 409: errorResponse("COLLECTION_IN_USE") },
})

export const getCollectionsByIdProductsRoute = createRoute({
  method: "get",
  path: "/collections/{id}/products",
  tags: ["Admin"],
  request: { params: idParam },
  responses: { 200: json("Products in collection order", z.object({ rows: z.array(collectionProduct) })), 404: errorResponse("Not found") },
})

export const putCollectionsByIdProductsRoute = createRoute({
  method: "put",
  path: "/collections/{id}/products",
  tags: ["Admin"],
  request: { params: idParam, body: { content: { "application/json": { schema: z.object({ productIds: z.array(z.string()) }) } } } },
  responses: { 200: json("Saved", z.object({ rows: z.array(collectionProduct) })), 400: errorResponse("Unknown, duplicate or too many products") },
})
