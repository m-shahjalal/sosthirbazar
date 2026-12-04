import { eq } from "drizzle-orm"
import { z } from "@hono/zod-openapi"

import type { Db } from "../../../database/client"
import { rawBatch } from "../../../database/raw-batch"
import { socialPlatforms, storeProfile, storeSeo, storeSocialLinks } from "../../../database/schema"
import { BadRequestError } from "../../../lib/app-errors"
import { nowIso } from "../../../lib/time"

const phone = z.string().trim().max(40)

export const infoSchema = z.object({
  hotline: phone,
  whatsapp: phone,
  email: z.union([z.literal(""), z.string().trim().email().max(200)]),
  address: z.string().trim().max(400),
  about: z.string().trim().max(2000),
  mission: z.string().trim().max(1000),
  vision: z.string().trim().max(1000),
  social: z.array(z.object({ platform: z.enum(socialPlatforms), url: z.string().trim().max(300) })).max(socialPlatforms.length),
})

export type InfoInput = z.infer<typeof infoSchema>

export async function readInfo(db: Db): Promise<InfoInput> {
  const [row, links] = await Promise.all([db.select().from(storeProfile).where(eq(storeProfile.id, 1)).get(), db.select().from(storeSocialLinks)])
  const byPlatform = new Map(links.map((l) => [l.platform, l.url]))
  return {
    hotline: row?.hotline ?? "",
    whatsapp: row?.whatsapp ?? "",
    email: row?.email ?? "",
    address: row?.address ?? "",
    about: row?.about ?? "",
    mission: row?.mission ?? "",
    vision: row?.vision ?? "",
    social: socialPlatforms.map((platform) => ({ platform, url: byPlatform.get(platform) ?? "" })),
  }
}

export async function saveInfo(db: Db, input: InfoInput): Promise<void> {
  const seen = new Set<string>()
  for (const item of input.social) {
    if (seen.has(item.platform)) throw new BadRequestError("A platform can be listed once", "SOCIAL_DUPLICATE")
    seen.add(item.platform)
    if (item.url !== "" && !/^https:\/\//.test(item.url)) throw new BadRequestError("Social links start with https://", "SOCIAL_URL_INVALID", { platform: item.platform })
  }
  const { social, ...fields } = input
  const set = { ...fields, updatedAt: nowIso() }
  await db.batch(
    rawBatch([
      db.insert(storeProfile).values({ id: 1, ...set }).onConflictDoUpdate({ target: storeProfile.id, set }),
      db.delete(storeSocialLinks),
      ...social.filter((item) => item.url !== "").map((item) => db.insert(storeSocialLinks).values({ platform: item.platform, url: item.url })),
    ]),
  )
}

/* --------------------------------------------------------------------- SEO */

export const seoSchema = z.object({
  siteTitle: z.string().trim().max(70),
  metaDescription: z.string().trim().max(200),
  ogImageUrl: z.string().trim().max(500),
  keywords: z.string().trim().max(300),
})

export type SeoInput = z.infer<typeof seoSchema>

const normalizeKeywords = (value: string) =>
  [...new Set(value.split(",").map((word) => word.trim()).filter(Boolean))].join(", ")

export async function readSeo(db: Db): Promise<SeoInput> {
  const row = await db.select().from(storeSeo).where(eq(storeSeo.id, 1)).get()
  return { siteTitle: row?.siteTitle ?? "", metaDescription: row?.metaDescription ?? "", ogImageUrl: row?.ogImageUrl ?? "", keywords: row?.keywords ?? "" }
}

export async function saveSeo(db: Db, input: SeoInput): Promise<void> {
  const set = { ...input, keywords: normalizeKeywords(input.keywords), updatedAt: nowIso() }
  await db.insert(storeSeo).values({ id: 1, ...set }).onConflictDoUpdate({ target: storeSeo.id, set })
}

/* ------------------------------------------------------------- collections */
