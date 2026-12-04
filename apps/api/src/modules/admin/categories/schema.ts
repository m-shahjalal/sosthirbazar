import { createRoute, z } from "@hono/zod-openapi"

import { slugSchema } from "../../../lib/slug"

export const createAdminCategoryRoute = createRoute({
  method: "post",
  path: "/categories",
  tags: ["Admin"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            name: z.string().min(1),
            slug: slugSchema,
            parentId: z.string().nullable().optional(),
            description: z.string().nullable().optional(),
            coverImage: z.string().nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      description: "Category created",
      content: {
        "application/json": {
          schema: z.object({ id: z.string(), ok: z.boolean() }),
        },
      },
    },
    400: {
      description: "Validation error",
      content: {
        "application/json": { schema: z.object({ error: z.string() }) },
      },
    },
  },
})

export const getCategoriesRoute = createRoute({
  method: "get",
  path: "/categories",
  tags: ["Admin"],
  responses: {
    200: {
      description: "List all categories",
      content: {
        "application/json": {
          schema: z.object({
            categories: z.array(
              z.object({
                id: z.string(),
                name: z.string(),
                slug: z.string(),
                description: z.string().nullable(),
                coverImage: z.string().nullable(),
                parentId: z.string().nullable(),
                sortOrder: z.number(),
                isActive: z.boolean(),
              })
            ),
          }),
        },
      },
    },
  },
})

export const patchCategoriesByIdRoute = createRoute({
  method: "patch",
  path: "/categories/{id}",
  tags: ["Admin"],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        "application/json": {
          schema: z.object({
            name: z.string().optional(),
            slug: slugSchema.optional(),
            description: z.string().nullable().optional(),
            parentId: z.string().nullable().optional(),
            coverImage: z.string().nullable().optional(),
            sortOrder: z.number().int().optional(),
            isActive: z.boolean().optional(),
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
      description: "Category updated",
      content: {
        "application/json": {
          schema: z.object({ id: z.string(), ok: z.boolean() }),
        },
      },
    },
  },
})
