import type { BatchItem } from "drizzle-orm/batch"
import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { readHomepage, readStoreProfile, readTracking, saveHomepage, saveStoreProfile, saveTracking } from "./store"
import { META_GRAPH_VERSION, isDevelopment, sendMetaTestEvent } from "../../storefront/events/tracking/meta"
import type { AppEnv } from "../../../lib/types"
import { realClientIp } from "../../../middleware/rate-limit"
import { getSettingsHomepageRoute, getSettingsStoreRoute, getSettingsTrackingRoute, postSettingsTrackingTestEventRoute, putSettingsHomepageRoute, putSettingsStoreRoute, putSettingsTrackingRoute } from "./schema"
import { secretStatus } from "./service"

export const settingsRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getSettingsStoreRoute, async (c) => c.json(await readStoreProfile(createDb(c.env.DB)), 200),)
  .openapi(putSettingsStoreRoute, async (c) => {
      const db = createDb(c.env.DB)
      await db.batch(saveStoreProfile(db, c.req.valid("json")) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
      return c.json(await readStoreProfile(db), 200)
    },)
  .openapi(getSettingsTrackingRoute, async (c) => c.json({ ...(await readTracking(createDb(c.env.DB))), ...secretStatus(c.env) }, 200),)
  .openapi(putSettingsTrackingRoute, async (c) => {
      const db = createDb(c.env.DB)
      await db.batch(saveTracking(db, c.req.valid("json")) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
      return c.json({ ...(await readTracking(db)), ...secretStatus(c.env) }, 200)
    },)
  .openapi(postSettingsTrackingTestEventRoute, async (c) => {
      const db = createDb(c.env.DB)
      const body = c.req.valid("json")
      const saved = await readTracking(db)
      const pixelId = body.metaPixelId !== undefined ? body.metaPixelId : saved.metaPixelId
      const testEventCode = body.metaTestEventCode !== undefined ? body.metaTestEventCode : saved.metaTestEventCode
      const result = await sendMetaTestEvent({
        pixelId,
        accessToken: c.env.META_ACCESS_TOKEN,
        mock: isDevelopment(c.env) && !c.env.META_ACCESS_TOKEN?.trim(),
        eventName: body.eventName,
        testEventCode,
        eventSourceUrl: c.env.STOREFRONT_ORIGIN,
        clientIp: realClientIp(c.req.raw.headers),
        userAgent: c.req.raw.headers.get("user-agent") ?? undefined,
      })
      return c.json({ ...result, graphVersion: META_GRAPH_VERSION }, 200)
    },)
  .openapi(getSettingsHomepageRoute, async (c) => c.json(await readHomepage(createDb(c.env.DB)), 200),)
  .openapi(putSettingsHomepageRoute, async (c) => {
      const db = createDb(c.env.DB)
      await db.batch(saveHomepage(db, c.req.valid("json")) as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]])
      return c.json(await readHomepage(db), 200)
    },)
