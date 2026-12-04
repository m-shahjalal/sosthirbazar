import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { categories } from "./category.schema"
import { oneOf, updatedAt } from "./shared"

/*
 * One typed table per settings group. Single-row tables use id INTEGER PRIMARY KEY CHECK (id = 1).
 * Secrets never live here: the Meta Conversions API token is the Worker secret META_ACCESS_TOKEN.
 */

export const trackingEvents = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase", "Search", "AddPaymentInfo", "AddToWishlist", "CompleteRegistration"] as const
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
    /** Customer facing contact and story texts for the storefront footer, contact and about areas. */
    whatsapp: text("whatsapp").notNull().default(""),
    about: text("about").notNull().default(""),
    mission: text("mission").notNull().default(""),
    vision: text("vision").notNull().default(""),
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
    gtmContainerId: text("gtm_container_id").notNull().default(""),
    tiktokPixelId: text("tiktok_pixel_id").notNull().default(""),
    /** When on (the default) the storefront asks before loading third-party trackers or sending server-side events. */
    requireConsent: integer("require_consent", { mode: "boolean" }).notNull().default(false),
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
    /** The top badge (announcement bar): on or off, with an optional link. */
    announcementEnabled: integer("announcement_enabled", { mode: "boolean" }).notNull().default(true),
    announcementHref: text("announcement_href").notNull().default(""),
    heroCtaLabel: text("hero_cta_label").notNull().default(""),
    heroCtaHref: text("hero_cta_href").notNull().default(""),
    /** USP bar, promo banners and hero slides as JSON (validated by homeSectionsSchema in lib/storefront-editor.ts). Empty means none set. */
    sectionsJson: text("sections_json").notNull().default(""),
    updatedAt: updatedAt(),
  },
  (table) => [check("storefront_homepage_single_row", sql`${table.id} = 1`)],
)

/** Hero images of the storefront home page, in display order. */
export const storefrontHeroImages = sqliteTable(
  "storefront_hero_images",
  {
    id: text("id").primaryKey(),
    position: integer("position").notNull(),
    imageUrl: text("image_url").notNull(),
    altText: text("alt_text").notNull().default(""),
  },
  (table) => [index("idx_storefront_hero_images_position").on(table.position), check("storefront_hero_images_position_check", sql`${table.position} >= 0`)],
)

/** Categories shown as the storefront header navigation, at most 5 (trigger storefront_nav_categories_max). */
export const storefrontNavCategories = sqliteTable(
  "storefront_nav_categories",
  {
    categoryId: text("category_id")
      .primaryKey()
      .references(() => categories.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (table) => [index("idx_storefront_nav_categories_position").on(table.position), check("storefront_nav_categories_position_check", sql`${table.position} >= 0`)],
)

export const socialPlatforms = ["facebook", "instagram", "youtube", "tiktok", "x", "linkedin"] as const
export type SocialPlatform = (typeof socialPlatforms)[number]

/** One row per platform that has a link (absent row means no link). */
export const storeSocialLinks = sqliteTable(
  "store_social_links",
  {
    platform: text("platform", { enum: socialPlatforms }).primaryKey(),
    url: text("url").notNull(),
  },
  (table) => [check("store_social_links_platform_check", oneOf(table.platform, socialPlatforms)), check("store_social_links_url_check", sql`${table.url} GLOB 'https://*' AND length(${table.url}) <= 300`)],
)

/** Search engine and share defaults of the storefront (single row). */
export const storeSeo = sqliteTable(
  "store_seo",
  {
    id: integer("id").primaryKey(),
    siteTitle: text("site_title").notNull().default(""),
    metaDescription: text("meta_description").notNull().default(""),
    ogImageUrl: text("og_image_url").notNull().default(""),
    /** Comma separated, trimmed. */
    keywords: text("keywords").notNull().default(""),
    updatedAt: updatedAt(),
  },
  (table) => [check("store_seo_single_row", sql`${table.id} = 1`)],
)
