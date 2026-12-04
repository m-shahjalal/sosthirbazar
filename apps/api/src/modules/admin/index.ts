import { OpenAPIHono } from "@hono/zod-openapi"

import type { AppEnv } from "../../lib/types"
import { categoriesRoutes } from "./categories/routes"
import { collectionsRoutes } from "./collections/routes"
import { customersRoutes } from "./customers/routes"
import { deliveryZonesRoutes } from "./delivery-zones/routes"
import { discountsRoutes } from "./discounts/routes"
import { inventoryRoutes } from "./inventory/routes"
import { menusRoutes } from "./menus/routes"
import { orderEditRoutes } from "./orders/edit-routes"
import { ordersRoutes } from "./orders/routes"
import { paymentsRoutes } from "./payments/routes"
import { productsRoutes } from "./products/routes"
import { profitRoutes } from "./reports/profit-routes"
import { reportsRoutes } from "./reports/routes"
import { libraryRoutesModule } from "./settings/library-routes"
import { settingsRoutes } from "./settings/routes"
import { unitsRoutes } from "./settings/units-routes"
import { storefrontOverviewRoutes } from "./storefront/overview-routes"
import { storefrontEditorRoutes } from "./storefront/routes"

/** Mounts every admin feature router. Auth and the permission matrix are applied in modules/index.ts. */
export const adminModule = new OpenAPIHono<AppEnv>()
  .route("/", ordersRoutes)
  .route("/", orderEditRoutes)
  .route("/", paymentsRoutes)
  .route("/", categoriesRoutes)
  .route("/", reportsRoutes)
  .route("/", profitRoutes)
  .route("/", discountsRoutes)
  .route("/", settingsRoutes)
  .route("/", unitsRoutes)
  .route("/", libraryRoutesModule)
  .route("/", deliveryZonesRoutes)
  .route("/", productsRoutes)
  .route("/", inventoryRoutes)
  .route("/", customersRoutes)
  .route("/", menusRoutes)
  .route("/", storefrontOverviewRoutes)
  .route("/", storefrontEditorRoutes)
  .route("/", collectionsRoutes)
