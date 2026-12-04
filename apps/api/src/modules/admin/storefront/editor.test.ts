import { beforeEach, describe, expect, it } from "vitest"

import { createTestEnv } from "../../../test-support/d1"
import { AppError } from "../../../lib/app-errors"
import { collectionInput, createCollection, deleteCollection, listCollectionProducts, listCollections, reorderCollections, setCollectionProducts, updateCollection } from "../collections/service"
import { readHero, saveHero } from "./hero"
import { emptySections, homeSectionsSchema, parseSections, readSections, saveSections } from "./home-sections"
import { readNav, saveNav } from "./nav"
import { orderForStorefront, readPublicHomeConfig } from "./public-home-config"
import { readStorefrontStats } from "./stats"
import { readInfo, readSeo, saveInfo, saveSeo } from "./store-info"

async function code(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run()
  } catch (error) {
    if (error instanceof AppError) return error.code
    throw error
  }
  return null
}

describe("storefront editor", () => {
  let env: ReturnType<typeof createTestEnv>
  const sql = (text: string, ...params: unknown[]) => env.sqlite.prepare(text).run(...params)

  beforeEach(() => {
    env = createTestEnv()
    for (let i = 1; i <= 7; i++) sql("INSERT INTO categories (id, name, slug) VALUES (?, ?, ?)", `c${i}`, `Cat ${i}`, `cat-${i}`)
    sql("INSERT INTO units (id, dimension, code, name_bn, name_en, symbol_bn, symbol_en, factor, status, sort_order) VALUES ('u1','count','pc','পিস','Piece','পিস','pc',1,'active',0)")
    for (const [id, status, stock] of [["p1", "published", 50], ["p2", "published", 3], ["p3", "published", 0], ["p4", "draft", 10]] as const) {
      sql("INSERT INTO products (id, category_id, name) VALUES (?, 'c1', ?)", id, `Product ${id}`)
      sql("INSERT INTO storefront_products (id, product_id, slug, status) VALUES (?, ?, ?, ?)", `s${id}`, id, `slug-${id}`, status)
      sql("INSERT INTO variants (id, product_id, sku, unit_id, unit_quantity, price, stock_quantity, low_stock_threshold, status) VALUES (?, ?, ?, 'u1', 1, 10000, ?, 5, 'active')", `v${id}`, id, `SKU-${id}`, stock)
    }
  })

  describe("navigation categories", () => {
    it("saves up to 5 in order and reads them back", async () => {
      const rows = await saveNav(env.db, ["c3", "c1", "c2"])
      expect(rows.map((row) => row.id)).toEqual(["c3", "c1", "c2"])
      expect((await readNav(env.db)).map((row) => row.slug)).toEqual(["cat-3", "cat-1", "cat-2"])
    })

    it("refuses a sixth item, duplicates and unknown categories, and keeps the old list", async () => {
      await saveNav(env.db, ["c1"])
      expect(await code(() => saveNav(env.db, ["c1", "c2", "c3", "c4", "c5", "c6"]))).toBe("NAV_CATEGORIES_MAX")
      expect(await code(() => saveNav(env.db, ["c1", "c1"]))).toBe("NAV_CATEGORY_DUPLICATE")
      expect(await code(() => saveNav(env.db, ["nope"]))).toBe("NAV_CATEGORY_UNKNOWN")
      expect((await readNav(env.db)).map((row) => row.id)).toEqual(["c1"])
    })

    it("the database itself refuses a sixth row", () => {
      for (let i = 1; i <= 5; i++) sql("INSERT INTO storefront_nav_categories (category_id, position) VALUES (?, ?)", `c${i}`, i)
      expect(() => sql("INSERT INTO storefront_nav_categories (category_id, position) VALUES ('c6', 6)")).toThrow(/NAV_CATEGORIES_MAX/)
    })

    it("an empty list clears the navigation", async () => {
      await saveNav(env.db, ["c1", "c2"])
      expect(await saveNav(env.db, [])).toEqual([])
    })
  })

  describe("hero and top badge", () => {
    it("round trips text, link, switch and ordered images", async () => {
      const input = {
        announcementEnabled: false,
        announcementText: "Free delivery",
        announcementHref: "/c/rice",
        heroBadge: "Fresh",
        heroTitle: "Hello",
        heroSubtitle: "Sub",
        heroCtaLabel: "Shop",
        heroCtaHref: "https://example.com/shop",
        images: [{ url: "/media/a.png", alt: "A" }, { url: "/media/b.png", alt: "" }],
      }
      await saveHero(env.db, input)
      expect(await readHero(env.db)).toEqual(input)
      await saveHero(env.db, { ...input, images: [{ url: "/media/b.png", alt: "B" }] })
      expect((await readHero(env.db)).images).toEqual([{ url: "/media/b.png", alt: "B" }])
    })
  })

  describe("store information", () => {
    it("stores contacts, texts and only the social links that have a url", async () => {
      await saveInfo(env.db, {
        hotline: "01700000000",
        whatsapp: "01800000000",
        email: "hi@example.com",
        address: "Dhaka",
        about: "About",
        mission: "Mission",
        vision: "Vision",
        social: [{ platform: "facebook", url: "https://facebook.com/x" }, { platform: "instagram", url: "" }],
      })
      const info = await readInfo(env.db)
      expect(info).toMatchObject({ hotline: "01700000000", whatsapp: "01800000000", about: "About", mission: "Mission", vision: "Vision" })
      expect(info.social.filter((item) => item.url)).toEqual([{ platform: "facebook", url: "https://facebook.com/x" }])
      const config = await readPublicHomeConfig(env.db)
      expect(config.info.address).toBe("Dhaka")
    })

    it("refuses a non https social link and a duplicate platform", async () => {
      const base = { hotline: "", whatsapp: "", email: "", address: "", about: "", mission: "", vision: "" }
      expect(await code(() => saveInfo(env.db, { ...base, social: [{ platform: "facebook", url: "http://x" }] }))).toBe("SOCIAL_URL_INVALID")
      expect(await code(() => saveInfo(env.db, { ...base, social: [{ platform: "facebook", url: "" }, { platform: "facebook", url: "" }] }))).toBe("SOCIAL_DUPLICATE")
    })
  })

  describe("SEO", () => {
    it("saves and normalises keywords", async () => {
      await saveSeo(env.db, { siteTitle: "Shop", metaDescription: "Desc", ogImageUrl: "/media/og.png", keywords: " rice, oil ,rice,, dal " })
      expect(await readSeo(env.db)).toEqual({ siteTitle: "Shop", metaDescription: "Desc", ogImageUrl: "/media/og.png", keywords: "rice, oil, dal" })
      expect((await readPublicHomeConfig(env.db)).seo.siteTitle).toBe("Shop")
    })
  })

  describe("collections", () => {
    const base = { shuffle: false, showOnHome: false, status: "active" as const }

    it("creates with a unique slug, appended at the end, and derives the type", async () => {
      const a = await createCollection(env.db, { ...base, titleBn: "ঈদ", titleEn: "Eid" })
      const b = await createCollection(env.db, { ...base, titleBn: "ঈদ", titleEn: "Eid", showOnHome: true })
      expect(a.slug).toBe("eid")
      expect(b.slug).toBe("eid-2")
      expect([a.sortOrder, b.sortOrder]).toEqual([0, 1])
      expect([a.type, b.type]).toEqual(["manual", "featured"])
      const s = await createCollection(env.db, { ...base, titleBn: "শীত", titleEn: "Winter", startsOn: "2020-01-01", endsOn: "2020-02-01" })
      expect(s.type).toBe("seasonal")
      expect(s.visibleNow).toBe(false)
    })

    it("renames, toggles shuffle and visibility, refuses an inverted window and a taken slug", async () => {
      const a = await createCollection(env.db, { ...base, titleBn: "A", titleEn: "A" })
      const b = await createCollection(env.db, { ...base, titleBn: "B", titleEn: "B" })
      const saved = await updateCollection(env.db, a.id, { titleBn: "নতুন", shuffle: true, status: "draft" })
      expect(saved).toMatchObject({ titleBn: "নতুন", shuffle: true, status: "draft", visibleNow: false })
      expect(await code(() => updateCollection(env.db, a.id, { startsOn: "2030-02-01", endsOn: "2030-01-01" }))).toBe("COLLECTION_WINDOW_INVALID")
      expect(await code(() => updateCollection(env.db, b.id, { slug: "a" }))).toBe("COLLECTION_SLUG_TAKEN")
    })

    it("stores a bilingual subtitle, clears it, and exposes it on the public home config", async () => {
      const a = await createCollection(env.db, { ...base, showOnHome: true, titleBn: "ঈদ", titleEn: "Eid", descriptionBn: "ঈদের সেরা অফার", descriptionEn: "Best Eid deals" })
      expect(a).toMatchObject({ descriptionBn: "ঈদের সেরা অফার", descriptionEn: "Best Eid deals" })
      expect((await readPublicHomeConfig(env.db)).collections[0]?.description).toEqual({ bn: "ঈদের সেরা অফার", en: "Best Eid deals" })
      const cleared = await updateCollection(env.db, a.id, { descriptionEn: "" })
      expect(cleared).toMatchObject({ descriptionBn: "ঈদের সেরা অফার", descriptionEn: null })
      expect(collectionInput.safeParse({ titleBn: "x", descriptionBn: "a".repeat(601) }).success).toBe(false)
    })

    it("reorders and refuses a stale list", async () => {
      const a = await createCollection(env.db, { ...base, titleBn: "A", titleEn: "A" })
      const b = await createCollection(env.db, { ...base, titleBn: "B", titleEn: "B" })
      const c = await createCollection(env.db, { ...base, titleBn: "C", titleEn: "C" })
      await reorderCollections(env.db, [c.id, a.id, b.id])
      expect((await listCollections(env.db)).map((row) => row.titleBn)).toEqual(["C", "A", "B"])
      expect(await code(() => reorderCollections(env.db, [a.id, b.id]))).toBe("COLLECTIONS_STALE")
    })

    it("attaches, orders and detaches products; counts follow", async () => {
      const a = await createCollection(env.db, { ...base, titleBn: "A", titleEn: "A" })
      await setCollectionProducts(env.db, a.id, ["p2", "p1", "p3"])
      expect((await listCollectionProducts(env.db, a.id)).map((row) => row.id)).toEqual(["p2", "p1", "p3"])
      expect((await listCollections(env.db))[0]?.productCount).toBe(3)
      await setCollectionProducts(env.db, a.id, ["p3"])
      expect((await listCollectionProducts(env.db, a.id)).map((row) => row.id)).toEqual(["p3"])
      expect(await code(() => setCollectionProducts(env.db, a.id, ["p1", "p1"]))).toBe("COLLECTION_PRODUCT_DUPLICATE")
      expect(await code(() => setCollectionProducts(env.db, a.id, ["ghost"]))).toBe("COLLECTION_PRODUCT_UNKNOWN")
      expect(await code(() => setCollectionProducts(env.db, "ghost", []))).toBe("NOT_FOUND")
    })

    it("delete removes the collection and its product links, but a menu link blocks it", async () => {
      const a = await createCollection(env.db, { ...base, titleBn: "A", titleEn: "A" })
      const b = await createCollection(env.db, { ...base, titleBn: "B", titleEn: "B" })
      await setCollectionProducts(env.db, a.id, ["p1"])
      sql("INSERT INTO menu_items (id, menu_id, label_bn, link_type, collection_id) VALUES ('mi', (select id from menus where handle='main'), 'x', 'collection', ?)", b.id)
      expect(await code(() => deleteCollection(env.db, b.id))).toBe("COLLECTION_IN_USE")
      await deleteCollection(env.db, a.id)
      expect((await listCollections(env.db)).map((row) => row.id)).toEqual([b.id])
      expect(env.sqlite.prepare("SELECT count(*) AS n FROM collection_products").all()[0]).toEqual({ n: 0 })
    })

    it("the storefront gets only visible collections shown on the home page, in order, with a stable shuffle", async () => {
      const a = await createCollection(env.db, { ...base, titleBn: "A", titleEn: "A", showOnHome: true })
      const b = await createCollection(env.db, { ...base, titleBn: "B", titleEn: "B", showOnHome: true, shuffle: true })
      await createCollection(env.db, { ...base, titleBn: "Hidden", titleEn: "Hidden", showOnHome: true, status: "draft" })
      await createCollection(env.db, { ...base, titleBn: "NotHome", titleEn: "NotHome" })
      await createCollection(env.db, { ...base, titleBn: "Old", titleEn: "Old", showOnHome: true, startsOn: "2020-01-01", endsOn: "2020-01-02" })
      await setCollectionProducts(env.db, a.id, ["p2", "p1"])
      await setCollectionProducts(env.db, b.id, ["p1", "p2", "p3", "p4"])
      await reorderCollections(env.db, [b.id, ...(await listCollections(env.db)).map((row) => row.id).filter((id) => id !== b.id)])
      const first = await readPublicHomeConfig(env.db, "2026-12-04")
      expect(first.collections.map((row) => row.slug)).toEqual(["b", "a"])
      expect(first.collections[1]?.productIds).toEqual(["sp2", "sp1"])
      const again = await readPublicHomeConfig(env.db, "2026-12-04")
      expect(again.collections[0]?.productIds).toEqual(first.collections[0]?.productIds)
      expect([...(first.collections[0]?.productIds ?? [])].sort()).toEqual(["sp1", "sp2", "sp3"])
      expect(orderForStorefront(["a", "b", "c", "d", "e", "f"], true, "x", "2026-12-04")).not.toEqual(orderForStorefront(["a", "b", "c", "d", "e", "f"], true, "x", "2026-12-05"))
    })
  })

  describe("stats", () => {
    it("counts published against hidden, stock health among published, and storefront orders only", async () => {
      sql("INSERT INTO customers (id, name, phone) VALUES ('cu', 'N', '+8801700000001')")
      const at = new Date()
      const place = (id: string, channel: string, status: string, units: number, variant = "vp1") => {
        sql("INSERT INTO orders (id, order_number, channel, customer_id, customer_name, customer_phone, order_status, delivery_fee, placed_at) VALUES (?, ?, ?, 'cu', 'N', '+8801700000001', ?, 0, ?)", id, id, channel, status, at.toISOString())
        sql("INSERT INTO order_items (id, order_id, variant_id, product_name, unit_label, quantity, unit_price) VALUES (?, ?, ?, 'x', 'pc', ?, 10000)", `${id}-i`, id, variant, units)
      }
      place("o1", "storefront", "pending", 2)
      place("o2", "storefront", "delivered", 1, "vp2")
      place("o3", "storefront", "cancelled", 5)
      place("o4", "pos", "delivered", 9)
      const stats = await readStorefrontStats(env.db, 30, at)
      expect(stats.orders.total).toBe(2)
      expect(stats.revenue.total).toBe(300)
      expect(stats.averageOrder.value).toBe(150)
      expect(stats.orders.series).toHaveLength(30)
      expect(stats.catalog).toEqual({ published: 3, hidden: 1 })
      expect(stats.stock).toEqual({ inStock: 1, low: 1, out: 1 })
      expect(stats.topProducts).toEqual([{ name: "Product p1", units: 2 }, { name: "Product p2", units: 1 }])
    })
  })
})

describe("home sections", () => {
  const text = (bn: string, en = "") => ({ bn, en })
  const full = {
    usp: { enabled: true, items: [{ icon: "truck" as const, title: text("দ্রুত", "Fast"), text: text("৬০ মিনিট", "60 minutes") }] },
    banners: [{ image: "/media/b.jpg", alt: text("ব্যানার"), href: "/c/rice" }],
    slides: [{ image: "/media/s.jpg", alt: text(""), badge: text(""), title: text("স্লাইড"), subtitle: text(""), ctaLabel: text("কিনুন"), ctaHref: "/c" }],
  }
  let env: ReturnType<typeof createTestEnv>
  beforeEach(() => {
    env = createTestEnv()
  })

  it("is empty until saved, and round trips what is saved", async () => {
    expect(await readSections(env.db)).toEqual(emptySections)
    await saveSections(env.db, full)
    expect(await readSections(env.db)).toEqual(full)
  })

  it("is part of the public home config, next to the unchanged hero", async () => {
    await saveSections(env.db, full)
    const config = await readPublicHomeConfig(env.db)
    expect(config.sections.slides).toHaveLength(1)
    expect(config.hero.images).toEqual([])
  })

  it("saving sections keeps the hero text", async () => {
    await saveHero(env.db, { announcementEnabled: true, announcementText: "", announcementHref: "", heroBadge: "b", heroTitle: "T", heroSubtitle: "", heroCtaLabel: "", heroCtaHref: "", images: [] })
    await saveSections(env.db, full)
    expect((await readHero(env.db)).heroTitle).toBe("T")
  })

  it("validates counts, icons and links", () => {
    const bad = (value: unknown) => homeSectionsSchema.safeParse(value).success
    expect(bad(full)).toBe(true)
    expect(bad({ ...full, banners: Array.from({ length: 5 }, () => full.banners[0]) })).toBe(false)
    expect(bad({ ...full, slides: Array.from({ length: 7 }, () => full.slides[0]) })).toBe(false)
    expect(bad({ ...full, usp: { enabled: true, items: [{ ...full.usp.items[0], icon: "nope" }] } })).toBe(false)
    expect(bad({ ...full, banners: [{ ...full.banners[0], href: "javascript:alert(1)" }] })).toBe(false)
    expect(bad({ ...full, banners: [{ ...full.banners[0], image: "" }] })).toBe(false)
  })

  it("treats unreadable stored JSON as nothing set", () => {
    expect(parseSections("{")).toEqual(emptySections)
    expect(parseSections('{"usp":1}')).toEqual(emptySections)
    expect(parseSections("")).toEqual(emptySections)
  })
})
