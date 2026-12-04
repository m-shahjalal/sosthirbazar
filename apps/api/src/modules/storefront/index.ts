import { OpenAPIHono } from "@hono/zod-openapi"

import type { AppEnv } from "../../lib/types"
import { catalogRoutes } from "./catalog/routes"
import { checkoutRoutes } from "./checkout/routes"
import { navigationRoutes } from "./content/navigation-routes"
import { contentRoutes } from "./content/routes"
import { eventsRoutes } from "./events/routes"
import { homeRoutes } from "./home/routes"
import { ordersRoutes } from "./orders/routes"

/** Mounts the public storefront feature routers under /storefront (see modules/index.ts). */
export const storefrontModule = new OpenAPIHono<AppEnv>()
  .route("/", catalogRoutes)
  .route("/", checkoutRoutes)
  .route("/", ordersRoutes)
  .route("/", contentRoutes)
  .route("/", eventsRoutes)
  .route("/", navigationRoutes)
  .route("/", homeRoutes)
