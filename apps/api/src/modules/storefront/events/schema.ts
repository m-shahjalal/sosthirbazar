import { createRoute, z } from "@hono/zod-openapi"

import { trackingEventInput } from "./tracking/schema"

export const postEventsRoute = createRoute({
  method: "post",
  path: "/events",
  tags: ["Storefront"],
  description:
    "Records a storefront event for first-party analytics and, with the visitor's consent, forwards it to Meta Conversions API and the TikTok Events API. Repeating an event id changes nothing.",
  request: { body: { content: { "application/json": { schema: trackingEventInput } } } },
  responses: {
    202: {
      description: "Event accepted",
      content: { "application/json": { schema: z.object({ ok: z.boolean() }) } },
    },
  },
})
