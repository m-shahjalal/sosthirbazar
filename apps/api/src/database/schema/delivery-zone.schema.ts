import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { oneOf } from "./shared"

export const zoneStatuses = ["active", "inactive"] as const

export const deliveryZones = sqliteTable(
  "delivery_zones",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    city: text("city").notNull().default("Dhaka"),
    deliveryFee: integer("delivery_fee").notNull().default(6000),
    freeDeliveryThreshold: integer("free_delivery_threshold").notNull().default(100000),
    estimatedMinutes: integer("estimated_minutes").notNull().default(60),
    status: text("status", { enum: zoneStatuses }).notNull().default("active"),
  },
  (table) => [
    uniqueIndex("uq_delivery_zones_city_name").on(table.city, table.name),
    index("idx_delivery_zones_status").on(table.status),
    check("delivery_zones_delivery_fee_check", sql`${table.deliveryFee} >= 0`),
    check("delivery_zones_threshold_check", sql`${table.freeDeliveryThreshold} >= 0`),
    check("delivery_zones_minutes_check", sql`${table.estimatedMinutes} > 0`),
    check("delivery_zones_status_check", oneOf(table.status, zoneStatuses)),
  ],
)

export type DeliveryZone = typeof deliveryZones.$inferSelect
