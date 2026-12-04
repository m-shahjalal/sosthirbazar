import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { readStorefrontOverview } from "./overview"
import { readStorefrontStats } from "./stats"
import type { AppEnv } from "../../../lib/types"
import { getStorefrontOverviewRoute, getStorefrontStatsRoute } from "./overview-schema"

export const storefrontOverviewRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getStorefrontStatsRoute, async (c) => c.json(await readStorefrontStats(createDb(c.env.DB)), 200),)
  .openapi(getStorefrontOverviewRoute, async (c) =>
      c.json(
        await readStorefrontOverview(createDb(c.env.DB), c.req.valid("query").days ?? 30, new Date(), {
          metaAccessTokenConfigured: Boolean(c.env.META_ACCESS_TOKEN),
        }),
        200,
      ),)
