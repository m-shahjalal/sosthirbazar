import type { MiddlewareHandler } from "hono"

import type { AppEnv } from "../lib/types"

/** Security headers for every response, and `private, no-store` for admin and order traffic (an order lookup, found or not, is never cached). */
export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next()
  const h = c.res.headers
  h.set("X-Content-Type-Options", "nosniff")
  h.set("Referrer-Policy", "strict-origin-when-cross-origin")
  // Swagger UI at /docs needs inline assets, so only the JSON API gets the strict policy.
  const path = new URL(c.req.url).pathname
  if (!path.startsWith("/docs")) h.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
  h.delete("x-powered-by")
  if (path.startsWith("/admin") || path.startsWith("/storefront/orders") || path.startsWith("/storefront/discounts")) {
    h.set("Cache-Control", "private, no-store")
  }
}
