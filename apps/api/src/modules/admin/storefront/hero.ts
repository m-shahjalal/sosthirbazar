import { asc, eq } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import type { Db } from "../../../database/client"
import { rawBatch } from "../../../database/raw-batch"
import { storefrontHeroImages, storefrontHomepage } from "../../../database/schema"
import { nowIso } from "../../../lib/time"

export const HERO_IMAGES_MAX = 5

export const link = z
  .string()
  .trim()
  .max(300)
  .refine((value) => value === "" || /^\/(?!\/)/.test(value) || /^https:\/\//.test(value), "Use a path like /products?category=rice or an https link")

/* -------------------------------------------------------------------- hero */

export const heroSchema = z.object({
  announcementEnabled: z.boolean(),
  announcementText: z.string().trim().max(200),
  announcementHref: link,
  heroBadge: z.string().trim().max(80),
  heroTitle: z.string().trim().max(120),
  heroSubtitle: z.string().trim().max(400),
  heroCtaLabel: z.string().trim().max(40),
  heroCtaHref: link,
  images: z.array(z.object({ url: z.string().trim().min(1).max(500), alt: z.string().trim().max(160) })).max(HERO_IMAGES_MAX),
})

export type HeroInput = z.infer<typeof heroSchema>

export async function readHero(db: Db): Promise<HeroInput> {
  const [row, images] = await Promise.all([
    db.select().from(storefrontHomepage).where(eq(storefrontHomepage.id, 1)).get(),
    db.select().from(storefrontHeroImages).orderBy(asc(storefrontHeroImages.position)),
  ])
  return {
    announcementEnabled: row?.announcementEnabled ?? true,
    announcementText: row?.announcementText ?? "",
    announcementHref: row?.announcementHref ?? "",
    heroBadge: row?.heroBadge ?? "",
    heroTitle: row?.heroTitle ?? "",
    heroSubtitle: row?.heroSubtitle ?? "",
    heroCtaLabel: row?.heroCtaLabel ?? "",
    heroCtaHref: row?.heroCtaHref ?? "",
    images: images.map((image) => ({ url: image.imageUrl, alt: image.altText })),
  }
}

export async function saveHero(db: Db, input: HeroInput): Promise<void> {
  const { images, ...fields } = input
  const set = { ...fields, updatedAt: nowIso() }
  await db.batch(
    rawBatch([
      db.insert(storefrontHomepage).values({ id: 1, ...set }).onConflictDoUpdate({ target: storefrontHomepage.id, set }),
      db.delete(storefrontHeroImages),
      ...images.map((image, position) => db.insert(storefrontHeroImages).values({ id: crypto.randomUUID(), position, imageUrl: image.url, altText: image.alt })),
    ]),
  )
}

/* ----------------------------------------------------------- home sections */
