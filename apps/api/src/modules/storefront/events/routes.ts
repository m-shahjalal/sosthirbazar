import { OpenAPIHono } from "@hono/zod-openapi"

import { createDb } from "../../../database/client"
import { limits } from "../../../lib/rate-limit"
import { handleTrackingEvent } from "./tracking/events"
import type { AppEnv } from "../../../lib/types"
import { rateLimit, realClientIp } from "../../../middleware/rate-limit"
import { postEventsRoute } from "./schema"

const router = new OpenAPIHono<AppEnv>()
router.use("/events", rateLimit("events", limits.events))

export const eventsRoutes = router
  .openapi(postEventsRoute, async (c) => {
      const headers = c.req.raw.headers
      const { forward } = await handleTrackingEvent({
        env: c.env,
        db: createDb(c.env.DB),
        event: c.req.valid("json"),
        clientIp: realClientIp(headers),
        userAgent: headers.get("user-agent") ?? undefined,
        requestId: c.get("requestId"),
      })
      if (forward) {
        try {
          c.executionCtx.waitUntil(forward)
        } catch {
          // No execution context (tests): the promise still settles on its own.
        }
      }
      return c.json({ ok: true }, 202)
    },)
