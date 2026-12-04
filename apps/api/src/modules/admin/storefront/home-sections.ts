import { eq } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import type { Db } from "../../../database/client"
import { storefrontHomepage } from "../../../database/schema"
import { nowIso } from "../../../lib/time"
import { link } from "./hero"

export const USP_MAX = 6

export const BANNERS_MAX = 4

export const SLIDES_MAX = 6

export const uspIcons = ["truck", "shield", "leaf", "gift", "refresh", "headset", "clock", "tag", "heart", "star", "card", "phone"] as const

const bilingual = (max: number) => z.object({ bn: z.string().trim().max(max), en: z.string().trim().max(max) })

export const image = z.string().trim().max(500)

/**
 * Home page blocks beyond the single hero: a strip of selling points (icon, title, text), promo banners (image and link) and
 * hero slides. With no slides the storefront keeps drawing the classic hero, so an existing configuration is unchanged.
 */
export const homeSectionsSchema = z.object({
  usp: z.object({
    enabled: z.boolean(),
    items: z.array(z.object({ icon: z.enum(uspIcons), title: bilingual(60), text: bilingual(120) })).max(USP_MAX),
  }),
  banners: z.array(z.object({ image: image.min(1), alt: bilingual(160), href: link })).max(BANNERS_MAX),
  slides: z
    .array(
      z.object({
        image: image.min(1),
        alt: bilingual(160),
        badge: bilingual(80),
        title: bilingual(120),
        subtitle: bilingual(300),
        ctaLabel: bilingual(40),
        ctaHref: link,
      }),
    )
    .max(SLIDES_MAX),
})

export type HomeSections = z.infer<typeof homeSectionsSchema>

export const emptySections: HomeSections = { usp: { enabled: true, items: [] }, banners: [], slides: [] }

/** Stored JSON back into the schema; anything unreadable is "nothing set" rather than an error on the storefront. */
export function parseSections(raw: string | null | undefined): HomeSections {
  if (!raw) return emptySections
  try {
    const parsed = homeSectionsSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : emptySections
  } catch {
    return emptySections
  }
}

export async function readSections(db: Db): Promise<HomeSections> {
  const row = await db.select({ json: storefrontHomepage.sectionsJson }).from(storefrontHomepage).where(eq(storefrontHomepage.id, 1)).get()
  return parseSections(row?.json)
}

export async function saveSections(db: Db, input: HomeSections): Promise<void> {
  const set = { sectionsJson: JSON.stringify(input), updatedAt: nowIso() }
  await db.insert(storefrontHomepage).values({ id: 1, ...set }).onConflictDoUpdate({ target: storefrontHomepage.id, set })
}

/* ---------------------------------------------------------------- nav items */
