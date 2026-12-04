import { OpenAPIHono } from "@hono/zod-openapi"
import { asc, eq, sql } from "drizzle-orm"

import { createDb } from "../../../database/client"
import { deliveryZones } from "../../../database/schema"
import { NotFoundError } from "../../../lib/app-errors"
import type { AppEnv } from "../../../lib/types"
import { getDeliveryZonesRoute, patchDeliveryZonesByIdRoute } from "./schema"
import { fromPaisa, toPaisa } from "../../../lib/money"

export const deliveryZonesRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getDeliveryZonesRoute, async (c) => {
      const db = createDb(c.env.DB)
      const rows = await db
        .select({
          id: deliveryZones.id,
          name: deliveryZones.name,
          city: deliveryZones.city,
          deliveryFee: deliveryZones.deliveryFee,
          freeDeliveryThreshold: deliveryZones.freeDeliveryThreshold,
          estimatedMinutes: deliveryZones.estimatedMinutes,
          isActive: sql<boolean>`${deliveryZones.status} = 'active'`.mapWith(Boolean),
        })
        .from(deliveryZones)
        .orderBy(asc(deliveryZones.name))
      return c.json(
        {
          zones: rows.map((zone) => ({
            ...zone,
            deliveryFee: fromPaisa(zone.deliveryFee),
            freeDeliveryThreshold: fromPaisa(zone.freeDeliveryThreshold),
          })),
        },
        200,
      )
    })
  .openapi(patchDeliveryZonesByIdRoute, async (c) => {
      const db = createDb(c.env.DB)
      const { id } = c.req.valid("param")
      const body = c.req.valid("json")
      const updated = await db
        .update(deliveryZones)
        .set({
          name: body.name,
          city: body.city,
          deliveryFee: body.deliveryFee === undefined ? undefined : toPaisa(body.deliveryFee),
          freeDeliveryThreshold: body.freeDeliveryThreshold === undefined ? undefined : toPaisa(body.freeDeliveryThreshold),
          estimatedMinutes: body.estimatedMinutes,
          status: body.isActive === undefined ? undefined : body.isActive ? "active" : "inactive",
        })
        .where(eq(deliveryZones.id, id))
        .returning({ id: deliveryZones.id })
        .get()
      if (!updated) throw new NotFoundError("Delivery zone not found")
      return c.json({ id, ok: true }, 200)
    })
