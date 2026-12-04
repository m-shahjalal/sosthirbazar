import { check, index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { products } from "./product.schema"
import { createdAt, now, oneOf } from "./shared"

export const trafficSources = ["direct", "social", "search", "referral"] as const
export type TrafficSource = (typeof trafficSources)[number]

export const storefrontEventTypes = ["page_view", "product_view", "add_to_cart", "begin_checkout", "purchase"] as const
export type StorefrontEventType = (typeof storefrontEventTypes)[number]

/**
 * First-party anonymous browsing sessions on the storefront.
 * `visitor_id` is a persistent browser identifier; `id` is a 30-minute activity session.
 */
export const storefrontSessions = sqliteTable(
  "storefront_sessions",
  {
    id: text("id").primaryKey(),
    visitorId: text("visitor_id").notNull(),
    source: text("source", { enum: trafficSources }).notNull().default("direct"),
    startedAt: text("started_at").notNull().default(now),
    lastSeenAt: text("last_seen_at").notNull().default(now),
  },
  (table) => [
    index("idx_storefront_sessions_started_at").on(table.startedAt),
    index("idx_storefront_sessions_visitor_id").on(table.visitorId),
    check("storefront_sessions_source_check", oneOf(table.source, trafficSources)),
  ],
)

/**
 * Storefront engagement events (`page_view`, `product_view`, `add_to_cart`, `begin_checkout`, `purchase`).
 */
export const storefrontEvents = sqliteTable(
  "storefront_events",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => storefrontSessions.id, { onDelete: "cascade" }),
    /** The browser-generated id shared with Meta, TikTok and GA4 (the order number for a purchase). A repeat of it is ignored. */
    eventId: text("event_id"),
    eventType: text("event_type", { enum: storefrontEventTypes }).notNull(),
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    path: text("path").notNull().default("/"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("uq_storefront_events_event_id").on(table.eventId),
    index("idx_storefront_events_type_created").on(table.eventType, table.createdAt),
    index("idx_storefront_events_session").on(table.sessionId),
    index("idx_storefront_events_product").on(table.productId),
    check("storefront_events_type_check", oneOf(table.eventType, storefrontEventTypes)),
  ],
)
