import { createRoute, z } from "@hono/zod-openapi"

import { errorSchema } from "../../lib/http-schemas"
import { facetCountsSchema, facetParam, listParams } from "../../lib/list"
import { storefrontOrderSchema } from "../storefront/orders/order-view"

const customerSchema = z.object({ id: z.string(), name: z.string(), phone: z.string(), email: z.string().nullable() })

const phoneField = z.string().trim().min(5).max(30).openapi({ example: "01712345678" })

export const sendRoute = createRoute({
  method: "post",
  path: "/account/otp/send",
  tags: ["Account"],
  request: { body: { content: { "application/json": { schema: z.object({ phone: phoneField, lang: z.enum(["bn", "en"]).default("bn") }) } } } },
  responses: {
    200: { description: "A code was sent", content: { "application/json": { schema: z.object({ sent: z.literal(true), expiresInSeconds: z.number(), resendInSeconds: z.number() }) } } },
    400: { description: "Invalid phone number", content: { "application/json": { schema: errorSchema } } },
    403: { description: "This number cannot sign in (blocked customer)", content: { "application/json": { schema: errorSchema } } },
    429: { description: "RATE_LIMITED, OTP_COOLDOWN or OTP_LOCKED. Retry-After says how long to wait.", content: { "application/json": { schema: errorSchema } } },
    502: { description: "SMS_FAILED: the provider did not accept the message", content: { "application/json": { schema: errorSchema } } },
  },
})

export const verifyRoute = createRoute({
  method: "post",
  path: "/account/otp/verify",
  tags: ["Account"],
  request: { body: { content: { "application/json": { schema: z.object({ phone: phoneField, code: z.string().trim().min(1).max(20) }) } } } },
  responses: {
    200: { description: "Signed in; the session cookie is set", content: { "application/json": { schema: z.object({ customer: customerSchema }) } } },
    400: { description: "OTP_INVALID (with attemptsLeft) or OTP_EXPIRED", content: { "application/json": { schema: errorSchema } } },
    403: { description: "Blocked customer", content: { "application/json": { schema: errorSchema } } },
    429: { description: "OTP_LOCKED or RATE_LIMITED", content: { "application/json": { schema: errorSchema } } },
  },
})

export const meRoute = createRoute({
  method: "get",
  path: "/account/me",
  tags: ["Account"],
  responses: {
    200: { description: "The signed-in customer", content: { "application/json": { schema: z.object({ customer: customerSchema }) } } },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})

export const sessionRoute = createRoute({
  method: "get",
  path: "/account/session",
  tags: ["Account"],
  responses: {
    200: { description: "The signed-in customer, or null for a visitor (never 401, so the storefront probe leaves no console error)", content: { "application/json": { schema: z.object({ customer: customerSchema.nullable() }) } } },
  },
})

export const patchMeRoute = createRoute({
  method: "patch",
  path: "/account/me",
  tags: ["Account"],
  request: { body: { content: { "application/json": { schema: z.object({ name: z.string().trim().min(2).max(120) }) } } } },
  responses: {
    200: { description: "The updated customer", content: { "application/json": { schema: z.object({ customer: customerSchema }) } } },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})

export const logoutRoute = createRoute({
  method: "post",
  path: "/account/logout",
  tags: ["Account"],
  responses: { 200: { description: "Signed out (also when there was no session)", content: { "application/json": { schema: z.object({ ok: z.literal(true) }) } } } },
})

export const ordersRoute = createRoute({
  method: "get",
  path: "/account/orders",
  tags: ["Account"],
  request: { query: z.object({ ...listParams, status: facetParam("Order statuses, comma separated") }) },
  responses: {
    200: {
      description: "One page of the customer's orders, newest first unless sorted by placedAt or amount",
      content: {
        "application/json": {
          schema: z.object({
            rows: z.array(z.object({ orderNumber: z.string(), orderStatus: z.string(), paymentStatus: z.string(), totalAmount: z.number(), placedAt: z.string(), itemCount: z.number() })),
            total: z.number(),
            all: z.number(),
            facets: facetCountsSchema,
          }),
        },
      },
    },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})

export const orderRoute = createRoute({
  method: "get",
  path: "/account/orders/{orderNumber}",
  tags: ["Account"],
  request: { params: z.object({ orderNumber: z.string().max(40) }) },
  responses: {
    200: { description: "One of the customer's orders", content: { "application/json": { schema: storefrontOrderSchema } } },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
    404: { description: "Not found, or the order belongs to someone else", content: { "application/json": { schema: errorSchema } } },
  },
})

export const addressesRoute = createRoute({
  method: "get",
  path: "/account/addresses",
  tags: ["Account"],
  responses: {
    200: {
      description: "The customer's saved addresses (created by their orders), default first",
      content: {
        "application/json": {
          schema: z.object({
            addresses: z.array(
              z.object({ id: z.string(), label: z.string(), addressLine1: z.string(), addressLine2: z.string().nullable(), postalCode: z.string().nullable(), isDefault: z.boolean(), zoneId: z.string(), zoneName: z.string(), city: z.string() }),
            ),
          }),
        },
      },
    },
    401: { description: "No customer session", content: { "application/json": { schema: errorSchema } } },
  },
})
