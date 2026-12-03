import { sql } from "drizzle-orm"
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { oneOf, updatedAt } from "./shared"

/*
 * One typed table per settings group. Single-row tables use id INTEGER PRIMARY KEY CHECK (id = 1).
 * Secrets never live here: the Meta Conversions API token is the Worker secret META_ACCESS_TOKEN.
 */

export const trackingEvents = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase"] as const
export type TrackingEvent = (typeof trackingEvents)[number]

export const storeProfile = sqliteTable(
  "store_profile",
  {
    id: integer("id").primaryKey(),
    name: text("name").notNull().default(""),
    hotline: text("hotline").notNull().default(""),
    email: text("email").notNull().default(""),
    address: text("address").notNull().default(""),
    city: text("city").notNull().default(""),
    country: text("country").notNull().default("Bangladesh"),
    /** Optional BIN / VAT registration number, printed on invoices only when set (trimmed, at most 40 characters). */
    binNumber: text("bin_number"),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("store_profile_single_row", sql`${table.id} = 1`),
    check("store_profile_bin_check", sql`${table.binNumber} IS NULL OR (length(${table.binNumber}) BETWEEN 1 AND 40 AND ${table.binNumber} = trim(${table.binNumber}))`),
  ],
)

export const trackingSettings = sqliteTable(
  "tracking_settings",
  {
    id: integer("id").primaryKey(),
    metaPixelId: text("meta_pixel_id").notNull().default(""),
    metaTestEventCode: text("meta_test_event_code").notNull().default(""),
    metaEnabled: integer("meta_enabled", { mode: "boolean" }).notNull().default(false),
    googleAnalyticsId: text("google_analytics_id").notNull().default(""),
    updatedAt: updatedAt(),
  },
  (table) => [check("tracking_settings_single_row", sql`${table.id} = 1`)],
)

export const trackingEventSettings = sqliteTable(
  "tracking_events",
  {
    event: text("event", { enum: trackingEvents }).primaryKey(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  },
  (table) => [check("tracking_events_event_check", oneOf(table.event, trackingEvents))],
)

export const storefrontHomepage = sqliteTable(
  "storefront_homepage",
  {
    id: integer("id").primaryKey(),
    announcementText: text("announcement_text").notNull().default(""),
    heroBadge: text("hero_badge").notNull().default(""),
    heroTitle: text("hero_title").notNull().default(""),
    heroSubtitle: text("hero_subtitle").notNull().default(""),
    /** Free text on purpose: it repeats the delivery zones' free-delivery threshold and ETA in marketing words. The hotline lives in store_profile. */
    freeDeliveryText: text("free_delivery_text").notNull().default(""),
    updatedAt: updatedAt(),
  },
  (table) => [check("storefront_homepage_single_row", sql`${table.id} = 1`)],
)
