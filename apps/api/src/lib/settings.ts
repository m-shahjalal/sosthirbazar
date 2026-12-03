import { z } from "@hono/zod-openapi"
import { asc, eq } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import type { Db } from "../database/client"
import {
  storeProfile,
  storefrontHomepage,
  trackingEventSettings,
  trackingEvents,
  trackingSettings,
  type TrackingEvent,
} from "../database/schema"
import { nowIso } from "./time"

/**
 * Typed store settings, one table per group (see database/README.md). Secrets never live here:
 * the Meta Conversions API token is the Worker secret META_ACCESS_TOKEN.
 */

const text = (max = 2000) => z.string().max(max)

/* ----------------------------------------------------------------- schemas */

export const storeProfileSchema = z.object({
  storeName: text(200),
  hotline: text(100),
  email: z.union([z.literal(""), z.string().email().max(200)]),
  address: text(),
  city: text(200),
  country: text(200),
  /** Optional BIN / VAT registration number. Printed on invoices only when set; an empty string clears it. */
  binNumber: z.string().trim().max(40).nullable(),
})
export type StoreProfileSettings = z.infer<typeof storeProfileSchema>

export const trackingSchema = z.object({
  metaPixelId: text(100),
  metaTestEventCode: text(100),
  metaEnabled: z.boolean(),
  googleAnalyticsId: text(100),
  events: z.record(z.enum(trackingEvents), z.boolean()),
})
export type TrackingSettings = z.infer<typeof trackingSchema>

export const homepageSchema = z.object({
  announcementText: text(),
  heroBadge: text(),
  heroTitle: text(),
  heroSubtitle: text(),
  freeDeliveryText: text(),
})
export type HomepageSettings = z.infer<typeof homepageSchema>

/* ------------------------------------------------------------------- reads */

export async function readStoreProfile(db: Db): Promise<StoreProfileSettings> {
  const row = await db.select().from(storeProfile).where(eq(storeProfile.id, 1)).get()
  return {
    storeName: row?.name ?? "",
    hotline: row?.hotline ?? "",
    email: row?.email ?? "",
    address: row?.address ?? "",
    city: row?.city ?? "",
    country: row?.country ?? "Bangladesh",
    binNumber: row?.binNumber ?? null,
  }
}

export async function readTracking(db: Db): Promise<TrackingSettings & { events: Record<TrackingEvent, boolean> }> {
  const [row, events] = await Promise.all([
    db.select().from(trackingSettings).where(eq(trackingSettings.id, 1)).get(),
    db.select().from(trackingEventSettings),
  ])
  const enabled = new Map(events.map((event) => [event.event, event.enabled]))
  return {
    metaPixelId: row?.metaPixelId ?? "",
    metaTestEventCode: row?.metaTestEventCode ?? "",
    metaEnabled: row?.metaEnabled ?? false,
    googleAnalyticsId: row?.googleAnalyticsId ?? "",
    events: Object.fromEntries(trackingEvents.map((event) => [event, enabled.get(event) ?? true])) as Record<TrackingEvent, boolean>,
  }
}

export async function readHomepage(db: Db): Promise<HomepageSettings> {
  const row = await db.select().from(storefrontHomepage).where(eq(storefrontHomepage.id, 1)).get()
  return {
    announcementText: row?.announcementText ?? "",
    heroBadge: row?.heroBadge ?? "",
    heroTitle: row?.heroTitle ?? "",
    heroSubtitle: row?.heroSubtitle ?? "",
    freeDeliveryText: row?.freeDeliveryText ?? "",
  }
}

/* ------------------------------------------------------------------ writes */

/** Upserts of the single row (id = 1); only the given fields change. */
export function saveStoreProfile(db: Db, value: Partial<StoreProfileSettings>): BatchItem<"sqlite">[] {
  const set = {
    name: value.storeName,
    hotline: value.hotline,
    email: value.email,
    address: value.address,
    city: value.city,
    country: value.country,
    // An empty string or null clears the number; undefined leaves it as it is.
    binNumber: value.binNumber === undefined ? undefined : value.binNumber?.trim() || null,
    updatedAt: nowIso(),
  }
  return [db.insert(storeProfile).values({ id: 1, ...set }).onConflictDoUpdate({ target: storeProfile.id, set })]
}

export function saveTracking(db: Db, value: Partial<TrackingSettings>): BatchItem<"sqlite">[] {
  const set = {
    metaPixelId: value.metaPixelId,
    metaTestEventCode: value.metaTestEventCode,
    metaEnabled: value.metaEnabled,
    googleAnalyticsId: value.googleAnalyticsId,
    updatedAt: nowIso(),
  }
  return [
    db.insert(trackingSettings).values({ id: 1, ...set }).onConflictDoUpdate({ target: trackingSettings.id, set }),
    ...Object.entries(value.events ?? {}).map(([event, enabled]) =>
      db
        .insert(trackingEventSettings)
        .values({ event: event as TrackingEvent, enabled })
        .onConflictDoUpdate({ target: trackingEventSettings.event, set: { enabled } }),
    ),
  ]
}

export function saveHomepage(db: Db, value: Partial<HomepageSettings>): BatchItem<"sqlite">[] {
  const set = { ...value, updatedAt: nowIso() }
  return [db.insert(storefrontHomepage).values({ id: 1, ...set }).onConflictDoUpdate({ target: storefrontHomepage.id, set })]
}
