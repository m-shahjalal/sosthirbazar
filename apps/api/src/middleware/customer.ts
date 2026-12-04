import { getCookie } from "hono/cookie"
import type { MiddlewareHandler } from "hono"

import { createDb } from "../database/client"
import { AppError } from "../lib/app-errors"
import { CUSTOMER_COOKIE, type CustomerIdentity, readCustomerSession } from "../modules/account/customer-auth"
import type { AppEnv } from "../lib/types"
import { customerLoginEnabled } from "../services/sms"

declare module "hono" {
  interface ContextVariableMap {
    customer: CustomerIdentity
  }
}

/**
 * Requires a storefront customer session (401 otherwise). It reads only the `bagdad_customer` cookie and the
 * `customer_sessions` table: an admin (Better Auth) session is not a customer session, and the reverse holds in `auth/guard.ts`.
 */
export const requireCustomer: MiddlewareHandler<AppEnv> = async (c, next) => {
  const customer = await readCustomerSession(createDb(c.env.DB), getCookie(c, CUSTOMER_COOKIE))
  if (!customer) return c.json({ error: "Sign in required", code: "UNAUTHENTICATED" }, 401)
  c.set("customer", customer)
  return next()
}

/** The OTP routes answer 404 while customer login is switched off (CUSTOMER_LOGIN=off). */
export const loginEnabled: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!customerLoginEnabled(c.env)) throw new AppError("Customer login is not available", 404, "CUSTOMER_LOGIN_DISABLED")
  return next()
}

/**
 * CSRF defence for cookie authenticated writes: a browser always sends `Origin` on a cross origin POST, and it must be
 * one of the configured storefront origins. Requests without `Origin` (scripts, tests) are not browser forms and pass.
 */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD" || c.req.method === "OPTIONS") return next()
  const origin = c.req.header("origin")
  const allowed = (c.env.CORS_ORIGIN ?? "http://localhost:3000").split(",").map((o) => o.trim())
  if (origin && !allowed.includes(origin)) return c.json({ error: "Origin not allowed", code: "FORBIDDEN" }, 403)
  return next()
}
