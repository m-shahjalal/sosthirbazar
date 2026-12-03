import { createAuth } from "../auth"
import { requireAuth } from "../auth/guard"
import type { AppHono } from "../lib/types"
import { accountModule } from "./account"
import { adminModule } from "./admin"
import { healthModule } from "./health"
import { mediaModule } from "./media"
import { storefrontModule } from "./storefront"
import { homeConfigModule } from "./storefront/home-config"
import { navigationModule } from "./storefront/navigation"

export function registerModules(app: AppHono) {
  // Better Auth owns /api/auth/*. Admin and uploads need a session; /admin also checks the role matrix.
  app.on(["GET", "POST"], "/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw))
  app.use("/admin/*", requireAuth({ matrix: true }))
  app.post("/media/upload", requireAuth())

  return app
    .route("/health", healthModule)
    .route("/storefront", storefrontModule)
    .route("/storefront", navigationModule)
    .route("/storefront", homeConfigModule)
    .route("/", accountModule)
    .route("/admin", adminModule)
    .route("/media", mediaModule)
}
