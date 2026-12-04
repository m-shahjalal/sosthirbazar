import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { purgeTags } from "../../../lib/cache-purge"
import { createCollection, deleteCollection, listCollectionProducts, listCollections, reorderCollections, setCollectionProducts, updateCollection } from "./service"
import type { AppEnv } from "../../../lib/types"
import { HOME_TAGS } from "../storefront/schema"
import { deleteCollectionsByIdRoute, getCollectionsByIdProductsRoute, getCollectionsRoute, patchCollectionsByIdRoute, postCollectionsRoute, putCollectionsByIdProductsRoute, putCollectionsOrderRoute } from "./schema"

export const collectionsRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getCollectionsRoute, async (c) =>
    c.json({ rows: await listCollections(createDb(c.env.DB)) }, 200),)
  .openapi(putCollectionsOrderRoute, async (c) => {
      const db = createDb(c.env.DB)
      await reorderCollections(db, c.req.valid("json").ids)
      await purgeTags(c, HOME_TAGS)
      return c.json({ rows: await listCollections(db) }, 200)
    },)
  .openapi(postCollectionsRoute, async (c) => {
      const created = await createCollection(createDb(c.env.DB), c.req.valid("json"))
      await purgeTags(c, HOME_TAGS)
      return c.json(created, 201)
    },)
  .openapi(patchCollectionsByIdRoute, async (c) => {
      const saved = await updateCollection(createDb(c.env.DB), c.req.valid("param").id, c.req.valid("json"))
      await purgeTags(c, [`collection:${saved.id}`, ...HOME_TAGS])
      return c.json(saved, 200)
    },)
  .openapi(deleteCollectionsByIdRoute, async (c) => {
      const { id } = c.req.valid("param")
      await deleteCollection(createDb(c.env.DB), id)
      await purgeTags(c, [`collection:${id}`, ...HOME_TAGS])
      return c.json({ ok: true }, 200)
    },)
  .openapi(getCollectionsByIdProductsRoute, async (c) => c.json({ rows: await listCollectionProducts(createDb(c.env.DB), c.req.valid("param").id) }, 200),)
  .openapi(putCollectionsByIdProductsRoute, async (c) => {
      const { id } = c.req.valid("param")
      const rows = await setCollectionProducts(createDb(c.env.DB), id, c.req.valid("json").productIds)
      await purgeTags(c, [`collection:${id}`, ...HOME_TAGS])
      return c.json({ rows }, 200)
    },)
