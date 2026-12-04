import { OpenAPIHono } from "@hono/zod-openapi"
import { and, asc, desc, eq, ne, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { categories } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import { nowIso } from "../../../lib/time"
import type { AppEnv } from "../../../lib/types"
import { createAdminCategoryRoute, getCategoriesRoute, patchCategoriesByIdRoute } from "./schema"

export const categoriesRoutes = new OpenAPIHono<AppEnv>()
  .openapi(createAdminCategoryRoute, async (c) => {
    const db = createDb(c.env.DB)
    const body = c.req.valid("json")

    const name = body.name.trim()
    const slug = body.slug.trim().toLowerCase()
    if (!slug) return c.json({ error: "Slug is required" }, 400)

    const slugTaken = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).get()
    if (slugTaken) return c.json({ error: `Slug "${slug}" already exists` }, 400)

    if (body.parentId) {
      const parent = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, body.parentId)).get()
      if (!parent) return c.json({ error: "Parent category not found" }, 400)
    }

    const last = await db
      .select({ sortOrder: categories.sortOrder })
      .from(categories)
      .orderBy(desc(categories.sortOrder))
      .get()

    const id = `cat-${crypto.randomUUID().slice(0, 8)}`
    await db.insert(categories).values({
      id,
      parentId: body.parentId ?? null,
      name,
      slug,
      description: body.description?.trim() || null,
      coverImage: body.coverImage?.trim() || null,
      sortOrder: (last?.sortOrder ?? 0) + 1,
      status: "active",
    })

    return c.json({ id, ok: true }, 201)
  })
  .openapi(getCategoriesRoute, async (c) => {
      const db = createDb(c.env.DB)
      const rows = await db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          coverImage: categories.coverImage,
          parentId: categories.parentId,
          sortOrder: categories.sortOrder,
          isActive: sql<boolean>`${categories.status} = 'active'`.mapWith(Boolean),
        })
        .from(categories)
        .orderBy(asc(categories.sortOrder))
      return c.json({ categories: rows }, 200)
    })
  .openapi(patchCategoriesByIdRoute, async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      const body = c.req.valid("json")
      const existing = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id)).get()
      if (!existing) throw new NotFoundError("Category not found")
      if (body.parentId === id) return c.json({ error: "A category cannot be its own parent", ok: false }, 400)
      if (body.slug !== undefined) {
        const slugTaken = await db
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.slug, body.slug), ne(categories.id, id)))
          .get()
        if (slugTaken) return c.json({ error: `Slug "${body.slug}" already exists`, ok: false }, 400)
      }
      await db
        .update(categories)
        .set({
          name: body.name,
          slug: body.slug,
          parentId: body.parentId,
          description: body.description,
          coverImage: body.coverImage,
          sortOrder: body.sortOrder,
          status: body.isActive === undefined ? undefined : body.isActive ? "active" : "archived",
          updatedAt: nowIso(),
        })
        .where(eq(categories.id, id))
      return c.json({ id, ok: true }, 200)
    })
