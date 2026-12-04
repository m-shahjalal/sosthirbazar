import { createRoute, z } from "@hono/zod-openapi"

import { trackingEvents } from "../../../database/schema"
import { homepageSchema, storeProfileSchema, trackingSchema, trackingUpdateSchema } from "./store"

/** Name or code contains the term (discounts are few; instr needs no LIKE escaping). */
/** Which server-side tracking secrets are set. The values never leave the Worker. */
const trackingStatusSchema = trackingSchema.extend({
  metaAccessTokenConfigured: z.boolean(),
  /** The token masked, for example "••••a1b2": enough to tell which secret is set, never the secret. */
  metaAccessTokenMasked: z.string().nullable(),
  /** The server logs the Meta call instead of sending it: development without a token. */
  metaDevMock: z.boolean(),
  graphVersion: z.string(),
  tiktokAccessTokenConfigured: z.boolean(),
  ga4ApiSecretConfigured: z.boolean(),
})

export const getSettingsStoreRoute = createRoute({
  method: "get",
  path: "/settings/store",
  tags: ["Admin"],
  responses: { 200: { description: "Store profile", content: { "application/json": { schema: storeProfileSchema } } } },
})

export const putSettingsStoreRoute = createRoute({
  method: "put",
  path: "/settings/store",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: storeProfileSchema.partial() } } } },
  responses: { 200: { description: "Saved store profile", content: { "application/json": { schema: storeProfileSchema } } } },
})

export const getSettingsTrackingRoute = createRoute({
  method: "get",
  path: "/settings/tracking",
  tags: ["Admin"],
  responses: {
    200: {
      description: "Tracking settings. The Meta token is a Worker secret and is never returned, only whether it is configured.",
      content: { "application/json": { schema: trackingStatusSchema } },
    },
  },
})

export const putSettingsTrackingRoute = createRoute({
  method: "put",
  path: "/settings/tracking",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: trackingUpdateSchema } } } },
  responses: {
    200: {
      description: "Saved tracking settings",
      content: { "application/json": { schema: trackingStatusSchema } },
    },
  },
})

export const postSettingsTrackingTestEventRoute = createRoute({
  method: "post",
  path: "/settings/tracking/test-event",
  tags: ["Admin"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            eventName: z.enum(trackingEvents).default("PageView"),
            metaPixelId: z.string().trim().max(100).optional(),
            metaTestEventCode: z.string().trim().max(100).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Result of sending a test event to Meta Conversions API",
      content: {
        "application/json": {
          schema: z.object({
            ok: z.boolean(),
            eventId: z.string(),
            eventName: z.enum(trackingEvents),
            testEventCode: z.string().nullable(),
            eventsReceived: z.number(),
            fbtraceId: z.string().nullable(),
            error: z.string().nullable(),
            mocked: z.boolean(),
            graphVersion: z.string(),
          }),
        },
      },
    },
  },
})

export const getSettingsHomepageRoute = createRoute({
  method: "get",
  path: "/settings/homepage",
  tags: ["Admin"],
  responses: { 200: { description: "Online store homepage text", content: { "application/json": { schema: homepageSchema } } } },
})

export const putSettingsHomepageRoute = createRoute({
  method: "put",
  path: "/settings/homepage",
  tags: ["Admin"],
  request: { body: { content: { "application/json": { schema: homepageSchema.partial() } } } },
  responses: { 200: { description: "Saved homepage text", content: { "application/json": { schema: homepageSchema } } } },
})
