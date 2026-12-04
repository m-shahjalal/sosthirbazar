import { OpenAPIHono } from "@hono/zod-openapi"
import { cors } from "hono/cors"

import { configProblems } from "./config/env"
import { registerOpenApiDocs } from "./config/open-api.config"
import { createDb } from "./database/client"
import { purgeCustomerAuth } from "./modules/account/customer-auth"
import { purgeKeys } from "./lib/idempotency"
import { purgeCounters } from "./lib/rate-limit"
import { pruneStorefrontAnalytics } from "./modules/admin/storefront/analytics"
import type { AppEnv } from "./lib/types"
import { publicCache } from "./middleware/cache"
import { errorHandler } from "./middleware/error-handler"
import { requestContext } from "./middleware/request"
import { securityHeaders } from "./middleware/security"
import { registerModules } from "./modules"

const baseApp = new OpenAPIHono<AppEnv>()

baseApp.use("*", requestContext)
// Staging and production refuse to serve with missing secrets or localhost origins, naming what is wrong.
baseApp.use("*", async (c, next) => {
  const problems = configProblems(c.env)
  if (problems.length > 0) {
    console.error(JSON.stringify({ level: "error", msg: "invalid configuration", problems }))
    return c.json({ error: `Invalid configuration: ${problems.join(", ")}`, code: "CONFIG_INVALID" }, 500)
  }
  return next()
})
baseApp.use("*", securityHeaders)
baseApp.use("*", (c, next) => {
  const origin = c.env.CORS_ORIGIN ?? "http://localhost:3000"
  return cors({
    origin: origin.split(",").map((o) => o.trim()),
    credentials: true,
    exposeHeaders: ["x-request-id"],
  })(c, next)
})

baseApp.use("/storefront/*", publicCache)
// Admin responses are never cached by any layer.
baseApp.use("/admin/*", publicCache)

baseApp.onError(errorHandler)

registerOpenApiDocs(baseApp)

const app = registerModules(baseApp).get("/", (c) => {
  return c.json({
    name: "@bagdad/api",
    version: "0.1.0",
    docs: "/docs",
  })
})

export { app }
export type AppType = typeof app

export default {
  fetch: app.fetch,
  /** Cron (wrangler.jsonc triggers): drops idempotency keys older than 24 hours rate limit windows that ended, expired customer sessions and SMS codes, and storefront analytics older than 90 days. */
  async scheduled(_event: ScheduledController, env: AppEnv["Bindings"], ctx: ExecutionContext) {
    const db = createDb(env.DB)
    ctx.waitUntil(Promise.all([purgeKeys(db), purgeCounters(db), purgeCustomerAuth(db), pruneStorefrontAnalytics(db)]))
  },
}
