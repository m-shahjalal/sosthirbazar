import { z } from "zod"

/**
 * The homepage document: an ordered list of sections, each validated by its own schema. Stored as JSON in
 * `page_versions.content_json` and `pages.draft_json`, edited by the admin (settings forms are generated from these
 * schemas) and rendered by the storefront. The API and both apps import this one file, so they cannot drift.
 *
 * `collectionId` and `categoryId` inside a section are soft references (no foreign key is possible inside JSON); the
 * admin delete checks refuse to remove a target that is in use and the storefront skips a section that no longer resolves.
 */

export const documentSchemaVersion = 1
export const limits = { sections: 25, blocks: 50, documentBytes: 262_144 } as const

export const sectionTypes = [
  "hero_carousel",
  "announcement",
  "category_strip",
  "usp_bar",
  "product_rail",
  "banner",
  "category_grid",
  "product_grid",
  "rich_text",
] as const
export type SectionType = (typeof sectionTypes)[number]

export const uspIcons = ["truck", "leaf", "shield", "undo", "clock", "phone", "tag", "heart"] as const
export type UspIcon = (typeof uspIcons)[number]

const dhakaDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date")

/** A bilingual text. Bangla is required, English falls back to Bangla when it is empty or absent. */
export const text = (max: number) =>
  z.object({
    bn: z.string().trim().min(1).max(max),
    en: z.string().trim().max(max).optional(),
  })
export const Text = text(500)
export type Text = z.infer<typeof Text>

export const Image = z.object({
  url: z.string().min(1).max(500),
  alt: text(160),
  width: z.int().min(1).max(10_000),
  height: z.int().min(1).max(10_000),
})
export type Image = z.infer<typeof Image>

export const linkTypes = ["collection", "category", "product", "page", "url"] as const
const safeUrl = (value: string) => (value.startsWith("/") && !value.startsWith("//")) || value.startsWith("https://")
export const Link = z
  .object({
    type: z.enum(linkTypes),
    /** Collection id, category id, product id, page key, or a path or https URL. */
    ref: z.string().trim().min(1).max(300),
  })
  .refine((link) => link.type !== "url" || safeUrl(link.ref), { message: "url", path: ["ref"] })
export type Link = z.infer<typeof Link>

const cta = z.object({ label: text(24), link: Link })
const align = z.enum(["start", "center"])
const id = z.uuid()

/** Fields every section has. */
const base = {
  id,
  enabled: z.boolean(),
  startsOn: dhakaDate.optional(),
  endsOn: dhakaDate.optional(),
}

const block = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) => z.object({ id, type: z.literal(type), ...shape })

const slide = block("slide", {
  desktopImage: Image.optional(),
  mobileImage: Image.optional(),
  badge: text(30).optional(),
  heading: text(80),
  subheading: text(160).optional(),
  cta: cta.optional(),
  align,
})
const categoryBlock = block("category", { categoryId: z.string().min(1).max(64) })
const uspBlock = block("usp", { icon: z.enum(uspIcons), title: text(40), text: text(80).optional() })
const bannerBlock = block("banner", { image: Image, link: Link, heading: text(60).optional(), cta: cta.optional() })

const categorySettings = (min: number, max: number, fallback: number) =>
  z.object({
    title: text(60).optional(),
    source: z.enum(["auto", "manual"]),
    limit: z.int().min(min).max(max).default(fallback),
  })

export const sectionSchemas = {
  hero_carousel: z.object({
    ...base,
    type: z.literal("hero_carousel"),
    settings: z.object({ autoplay: z.boolean(), intervalSec: z.int().min(4).max(12) }),
    blocks: z.array(slide).min(1).max(5),
  }),
  announcement: z.object({
    ...base,
    type: z.literal("announcement"),
    settings: z.object({ text: text(140), link: Link.optional(), dismissible: z.boolean(), tone: z.enum(["brand", "offer"]) }),
  }),
  category_strip: z.object({
    ...base,
    type: z.literal("category_strip"),
    settings: categorySettings(6, 16, 12),
    blocks: z.array(categoryBlock).max(limits.blocks).optional(),
  }),
  usp_bar: z.object({
    ...base,
    type: z.literal("usp_bar"),
    settings: z.object({}),
    blocks: z.array(uspBlock).min(2).max(4),
  }),
  product_rail: z.object({
    ...base,
    type: z.literal("product_rail"),
    settings: z.object({
      title: text(60),
      collectionId: z.string().min(1).max(64),
      limit: z.int().min(4).max(12),
      minProducts: z.int().min(1).max(12),
      seeAll: z.boolean(),
    }),
  }),
  banner: z.object({
    ...base,
    type: z.literal("banner"),
    settings: z.object({ columns: z.int().min(1).max(3) }),
    blocks: z.array(bannerBlock).min(1).max(3),
  }),
  category_grid: z.object({
    ...base,
    type: z.literal("category_grid"),
    settings: categorySettings(4, 12, 8),
    blocks: z.array(categoryBlock).max(limits.blocks).optional(),
  }),
  product_grid: z.object({
    ...base,
    type: z.literal("product_grid"),
    settings: z.object({ title: text(60), collectionId: z.string().min(1).max(64), pageSize: z.literal(12), loadMore: z.boolean() }),
  }),
  rich_text: z.object({
    ...base,
    type: z.literal("rich_text"),
    /** Limited markdown (paragraphs, bold, lists, links); sanitised again at render. */
    settings: z.object({ body: text(4000), align }),
  }),
} as const satisfies Record<SectionType, z.ZodType>

type Schemas = typeof sectionSchemas
export type Section<T extends SectionType = SectionType> = { [K in T]: z.infer<Schemas[K]> }[T]
export type Slide = z.infer<typeof slide>

const withRules = <T extends z.ZodType<{ startsOn?: string | undefined; endsOn?: string | undefined; type: string; settings: unknown; blocks?: unknown[] | undefined }>>(schema: T) =>
  schema.superRefine((section, ctx) => {
    if (section.startsOn && section.endsOn && section.endsOn < section.startsOn) ctx.addIssue({ code: "custom", path: ["endsOn"], message: "window" })
    const settings = section.settings as { source?: string }
    if ((section.type === "category_strip" || section.type === "category_grid") && settings.source === "manual" && (section.blocks?.length ?? 0) === 0) {
      ctx.addIssue({ code: "custom", path: ["blocks"], message: "manual_needs_blocks" })
    }
  })

/** One section, any type. Unknown types fail here; the storefront drops them instead of failing the page (see lib/pages.ts). */
export const sectionSchema = withRules(
  z.discriminatedUnion("type", [
    sectionSchemas.hero_carousel,
    sectionSchemas.announcement,
    sectionSchemas.category_strip,
    sectionSchemas.usp_bar,
    sectionSchemas.product_rail,
    sectionSchemas.banner,
    sectionSchemas.category_grid,
    sectionSchemas.product_grid,
    sectionSchemas.rich_text,
  ]),
)

/** The types the union accepts, for the parity test against `sectionTypes` and the registry. */
export const unionTypes = Object.keys(sectionSchemas) as SectionType[]

export const documentSchema = z.object({
  schemaVersion: z.literal(documentSchemaVersion),
  sections: z.array(sectionSchema).max(limits.sections),
})
export type HomeDocument = z.infer<typeof documentSchema>

/** UTF-8 size of the serialised document, the number that the 256 KB limit applies to. */
export const documentBytes = (document: unknown): number => new TextEncoder().encode(JSON.stringify(document)).length

export type DocumentProblem = { sectionId: string | null; path: string; message: string }

/** Validates a whole document: caps first (sections, size), then every section, so the admin can show every error at once. */
export function validateDocument(input: unknown): { ok: true; document: HomeDocument } | { ok: false; errors: DocumentProblem[] } {
  if (documentBytes(input) > limits.documentBytes) return { ok: false, errors: [{ sectionId: null, path: "", message: "too_large" }] }
  const raw = input as { schemaVersion?: unknown; sections?: unknown } | null
  if (!raw || typeof raw !== "object" || raw.schemaVersion !== documentSchemaVersion || !Array.isArray(raw.sections)) {
    return { ok: false, errors: [{ sectionId: null, path: "", message: "shape" }] }
  }
  if (raw.sections.length > limits.sections) return { ok: false, errors: [{ sectionId: null, path: "sections", message: "too_many_sections" }] }
  const errors: DocumentProblem[] = []
  const sections: Section[] = []
  raw.sections.forEach((candidate, index) => {
    const result = sectionSchema.safeParse(candidate)
    if (result.success) {
      sections.push(result.data as Section)
      return
    }
    const sectionId = typeof (candidate as { id?: unknown })?.id === "string" ? (candidate as { id: string }).id : null
    for (const issue of result.error.issues) errors.push({ sectionId, path: [index, ...issue.path].join("."), message: issue.message })
  })
  const ids = new Set<string>()
  for (const section of sections) {
    if (ids.has(section.id)) errors.push({ sectionId: section.id, path: "id", message: "duplicate_id" })
    ids.add(section.id)
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, document: { schemaVersion: documentSchemaVersion, sections } }
}

/** What "add section" starts from: a valid section with placeholder Bangla and English texts. */
export function defaultSection<T extends SectionType>(type: T, newId: () => string = () => crypto.randomUUID()): Section<T> {
  const t = (bn: string, en: string) => ({ bn, en })
  const common = { id: newId(), enabled: true }
  const defaults: { [K in SectionType]: Section<K> } = {
    hero_carousel: {
      ...common,
      type: "hero_carousel",
      settings: { autoplay: false, intervalSec: 6 },
      blocks: [{ id: newId(), type: "slide", heading: t("নতুন স্লাইড", "New slide"), align: "start" }],
    },
    announcement: { ...common, type: "announcement", settings: { text: t("এখানে ঘোষণা লিখুন", "Write your announcement here"), dismissible: true, tone: "brand" } },
    category_strip: { ...common, type: "category_strip", settings: { source: "auto", limit: 12 } },
    usp_bar: {
      ...common,
      type: "usp_bar",
      settings: {},
      blocks: [
        { id: newId(), type: "usp", icon: "truck", title: t("দ্রুত ডেলিভারি", "Fast delivery") },
        { id: newId(), type: "usp", icon: "leaf", title: t("তাজা পণ্য", "Fresh products") },
      ],
    },
    product_rail: { ...common, type: "product_rail", settings: { title: t("নতুন পণ্য", "New products"), collectionId: "", limit: 8, minProducts: 4, seeAll: true } },
    banner: {
      ...common,
      type: "banner",
      settings: { columns: 1 },
      blocks: [{ id: newId(), type: "banner", image: { url: "", alt: t("ব্যানার", "Banner"), width: 1200, height: 400 }, link: { type: "url", ref: "/" } }],
    },
    category_grid: { ...common, type: "category_grid", settings: { source: "auto", limit: 8 } },
    product_grid: { ...common, type: "product_grid", settings: { title: t("সব পণ্য", "All products"), collectionId: "", pageSize: 12, loadMore: true } },
    rich_text: { ...common, type: "rich_text", settings: { body: t("এখানে লিখুন", "Write here"), align: "start" } },
  }
  return defaults[type] as Section<T>
}

/** Registry of the section types for the admin picker: schema and defaults per type. */
export const sectionRegistry = Object.fromEntries(
  sectionTypes.map((type) => [type, { type, schema: sectionSchemas[type], defaults: () => defaultSection(type) }]),
) as { [K in SectionType]: { type: K; schema: Schemas[K]; defaults: () => Section<K> } }
