// biome-ignore-all lint/suspicious/noExplicitAny: fixtures mutate deeply nested section shapes that the strict types forbid.
import { describe, expect, it } from "vitest"

import {
  defaultSection,
  documentBytes,
  documentSchema,
  limits,
  sectionRegistry,
  sectionSchema,
  sectionSchemas,
  sectionTypes,
  unionTypes,
  validateDocument,
  type Section,
  type SectionType,
} from "./home-sections"

let counter = 0
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`
const doc = (...sections: unknown[]) => ({ schemaVersion: 1, sections })

/** A defaults section made valid where the default needs a target the admin must pick. */
function filled(type: SectionType): Section {
  const section = defaultSection(type, uuid) as Record<string, any>
  if (type === "product_rail" || type === "product_grid") section.settings.collectionId = "c1"
  if (type === "banner") section.blocks[0].image.url = "/media/a.jpg"
  return section as Section
}

describe("section registry", () => {
  it("has the same types in the list, the schemas, the union and the registry", () => {
    expect([...unionTypes].sort()).toEqual([...sectionTypes].sort())
    expect(Object.keys(sectionRegistry).sort()).toEqual([...sectionTypes].sort())
    expect(Object.keys(sectionSchemas).sort()).toEqual([...sectionTypes].sort())
    expect(sectionTypes).toHaveLength(9)
  })

  it.each(sectionTypes)("%s: its defaults validate once the required target is filled", (type) => {
    expect(sectionSchema.safeParse(filled(type)).success).toBe(true)
    expect(sectionRegistry[type].schema.safeParse(filled(type)).success).toBe(true)
  })

  it("starts a rail, grid or banner in the needs-attention state until a target is picked", () => {
    expect(sectionSchema.safeParse(defaultSection("product_rail", uuid)).success).toBe(false)
    expect(sectionSchema.safeParse(defaultSection("product_grid", uuid)).success).toBe(false)
    expect(sectionSchema.safeParse(defaultSection("banner", uuid)).success).toBe(false)
  })
})

describe("document validation", () => {
  it("accepts a document with every section type", () => {
    const result = validateDocument(doc(...sectionTypes.map(filled)))
    expect(result.ok).toBe(true)
    expect(documentSchema.safeParse(doc(...sectionTypes.map(filled))).success).toBe(true)
  })

  it("accepts an empty document", () => {
    expect(validateDocument(doc()).ok).toBe(true)
  })

  it("rejects an unknown section type and wrong schema versions", () => {
    expect(validateDocument(doc({ id: uuid(), type: "carousel", enabled: true, settings: {} })).ok).toBe(false)
    expect(validateDocument({ schemaVersion: 2, sections: [] }).ok).toBe(false)
    expect(validateDocument(null).ok).toBe(false)
    expect(validateDocument({ schemaVersion: 1 }).ok).toBe(false)
  })

  it("reports every invalid section with its id and path", () => {
    const bad = filled("announcement") as Record<string, any>
    bad.settings.text = { bn: "" }
    const other = filled("usp_bar") as Record<string, any>
    other.blocks = other.blocks.slice(0, 1)
    const result = validateDocument(doc(bad, other))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.map((e) => e.sectionId)).toContain(bad.id)
      expect(result.errors.map((e) => e.sectionId)).toContain(other.id)
      expect(result.errors.some((e) => e.path.startsWith("0.settings.text"))).toBe(true)
    }
  })

  it("requires Bangla text and allows English to be missing", () => {
    const section = filled("announcement") as Record<string, any>
    section.settings.text = { bn: "শুধু বাংলা" }
    expect(sectionSchema.safeParse(section).success).toBe(true)
    section.settings.text = { en: "English only" }
    expect(sectionSchema.safeParse(section).success).toBe(false)
  })

  it("enforces text lengths", () => {
    const section = filled("announcement") as Record<string, any>
    section.settings.text = { bn: "ক".repeat(141) }
    expect(sectionSchema.safeParse(section).success).toBe(false)
    section.settings.text = { bn: "ক".repeat(140) }
    expect(sectionSchema.safeParse(section).success).toBe(true)
  })

  it("enforces numeric limits and block counts", () => {
    const hero = filled("hero_carousel") as Record<string, any>
    hero.settings.intervalSec = 3
    expect(sectionSchema.safeParse(hero).success).toBe(false)
    hero.settings.intervalSec = 4
    expect(sectionSchema.safeParse(hero).success).toBe(true)
    hero.blocks = Array.from({ length: 6 }, () => ({ ...hero.blocks[0], id: uuid() }))
    expect(sectionSchema.safeParse(hero).success).toBe(false)
    hero.blocks = []
    expect(sectionSchema.safeParse(hero).success).toBe(false)
    const rail = filled("product_rail") as Record<string, any>
    rail.settings.limit = 13
    expect(sectionSchema.safeParse(rail).success).toBe(false)
  })

  it("caps blocks at 50 and sections at 25", () => {
    const strip = filled("category_strip") as Record<string, any>
    strip.settings.source = "manual"
    strip.blocks = Array.from({ length: 50 }, (_, i) => ({ id: uuid(), type: "category", categoryId: `c${i}` }))
    expect(sectionSchema.safeParse(strip).success).toBe(true)
    strip.blocks.push({ id: uuid(), type: "category", categoryId: "extra" })
    expect(sectionSchema.safeParse(strip).success).toBe(false)
    const many = Array.from({ length: limits.sections + 1 }, () => filled("rich_text"))
    expect(validateDocument(doc(...many)).ok).toBe(false)
    expect(validateDocument(doc(...many.slice(0, limits.sections))).ok).toBe(true)
  })

  it("needs blocks for a manual category source", () => {
    const strip = filled("category_grid") as Record<string, any>
    strip.settings.source = "manual"
    expect(sectionSchema.safeParse(strip).success).toBe(false)
  })

  it("refuses a schedule that ends before it starts and malformed dates", () => {
    const section = filled("rich_text") as Record<string, any>
    section.startsOn = "2026-12-10"
    section.endsOn = "2026-12-01"
    expect(sectionSchema.safeParse(section).success).toBe(false)
    section.endsOn = "2026-12-10"
    expect(sectionSchema.safeParse(section).success).toBe(true)
    section.endsOn = "10/12/2026"
    expect(sectionSchema.safeParse(section).success).toBe(false)
  })

  it("only allows safe link URLs", () => {
    const banner = filled("banner") as Record<string, any>
    for (const ref of ["javascript:alert(1)", "//evil.example", "http://plain.example"]) {
      banner.blocks[0].link = { type: "url", ref }
      expect(sectionSchema.safeParse(banner).success).toBe(false)
    }
    for (const ref of ["/collections/deals", "https://example.com/a"]) {
      banner.blocks[0].link = { type: "url", ref }
      expect(sectionSchema.safeParse(banner).success).toBe(true)
    }
  })

  it("rejects duplicate section ids", () => {
    const a = filled("rich_text")
    expect(validateDocument(doc(a, { ...a })).ok).toBe(false)
  })

  it("rejects a document over 256 KB", () => {
    const section = filled("rich_text") as Record<string, any>
    const big = doc(...Array.from({ length: 25 }, () => ({ ...section, id: uuid(), settings: { ...section.settings, body: { bn: "ক".repeat(4000) } } })))
    expect(documentBytes(big)).toBeGreaterThan(limits.documentBytes)
    const result = validateDocument(big)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]?.message).toBe("too_large")
  })
})
