#!/usr/bin/env node
// Idempotent demo seed for the LOCAL D1 database and LOCAL R2 bucket (wrangler --local).
//   pnpm --filter @bagdad/api seed:demo [-- --skip-images] [-- --dry-run]
// Re-running updates the demo rows in place. Stock is written once as an opening `count` movement per variant (stock_quantity
// equals the sum of its movements); later runs never touch stock, so sales and adjustments are preserved.
import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { collectionDefs, existingProductImages, products, subCategories, topCategories } from "./data.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const apiDir = join(here, "..", "..")
const args = new Set(process.argv.slice(2))
// `--env dev|staging|production` seeds the REMOTE database and bucket of that wrangler env; default is local.
const envArg = process.argv.find((a) => a.startsWith("--env="))?.slice(6)
const REMOTE = Boolean(envArg)
const DB = REMOTE ? `sosthirbazar-db-${envArg}` : "sosthirbazar-db"
const BUCKET = REMOTE ? `sosthirbazar-media-${envArg}` : "sosthirbazar-media"
const target = REMOTE ? ["--remote", "--env", envArg] : ["--local"]
const MEDIA = (key) => `/media/demo/${key}.webp`

const q = (value) => (value === null || value === undefined ? "NULL" : `'${String(value).replace(/'/g, "''")}'`)
const n = (value) => (value === null || value === undefined ? "NULL" : String(Math.round(value)))
const poisha = (taka) => Math.round(taka * 100)
const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
const bnDigits = (value) => String(value).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)])
const unitSymbol = {
  "unit-g": ["গ্রাম", "g"], "unit-kg": ["কেজি", "kg"], "unit-litre": ["লিটার", "L"], "unit-ml": ["মিলি", "ml"], "unit-piece": ["পিস", "pc"], "unit-pack": ["প্যাক", "pack"],
}
const sql = []
const add = (statement) => sql.push(`${statement};`)

/* ---------------------------------------------------------------- categories */
const CAT_COLS = "id, parent_id, name, name_en, slug, description, description_en, cover_image, sort_order, status, show_in_menu"
const CAT_UPDATE = "name_en = excluded.name_en, description = excluded.description, description_en = excluded.description_en, cover_image = excluded.cover_image, sort_order = excluded.sort_order, status = 'active', show_in_menu = 1"
for (const c of topCategories) {
  add(`INSERT INTO categories (${CAT_COLS}) VALUES (${q(c.id)}, NULL, ${q(c.bn)}, ${q(c.en)}, ${q(c.slug)}, ${q(c.dBn)}, ${q(c.dEn)}, ${q(MEDIA(c.cover))}, ${c.sort}, 'active', 1) ON CONFLICT(id) DO UPDATE SET ${CAT_UPDATE}`)
}
subCategories.forEach(([id, parent, bn, en, slug], index) => {
  add(`INSERT INTO categories (${CAT_COLS}) VALUES (${q(id)}, ${q(parent)}, ${q(bn)}, ${q(en)}, ${q(slug)}, NULL, NULL, NULL, ${index}, 'active', 1) ON CONFLICT(id) DO UPDATE SET name = excluded.name, ${CAT_UPDATE}`)
})

/* ------------------------------------------------------------------- options */
add(`INSERT INTO options (id, name_bn, name_en, sort_order) VALUES ('opt-demo-size', 'প্যাক সাইজ', 'Pack size', 0) ON CONFLICT(id) DO UPDATE SET name_bn = excluded.name_bn, name_en = excluded.name_en`)

/* ------------------------------------------------------------------ products */
const slugs = new Set()
const productIdByKey = new Map()
const sf = []
products.forEach((p, index) => {
  const pid = `demo-p-${p.k}`
  productIdByKey.set(p.k, pid)
  let slug = slugify(p.en)
  if (slugs.has(slug)) slug = `${slug}-${index}`
  slugs.add(slug)
  const imgId = `demo-img-${p.k}`
  add(`INSERT INTO products (id, category_id, name, description, is_perishable, is_organic, status) VALUES (${q(pid)}, ${q(p.c)}, ${q(p.bn)}, ${q(p.d)}, ${p.p ? 1 : 0}, ${p.o ? 1 : 0}, 'active') ON CONFLICT(id) DO UPDATE SET category_id = excluded.category_id, name = excluded.name, description = excluded.description, is_perishable = excluded.is_perishable, is_organic = excluded.is_organic, status = 'active', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
  add(`INSERT INTO product_images (id, product_id, url, alt_text, sort_order, is_primary) VALUES (${q(imgId)}, ${q(pid)}, ${q(MEDIA(p.img))}, ${q(`${p.bn} - ${p.en}`)}, 0, 1) ON CONFLICT(id) DO UPDATE SET url = excluded.url, alt_text = excluded.alt_text`)
  add(`INSERT INTO storefront_products (id, product_id, slug, short_description, status, published_at, is_featured, sort_order, seo_title, seo_description, seo_keywords) VALUES (${q(`demo-sf-${p.k}`)}, ${q(pid)}, ${q(slug)}, ${q(p.d)}, 'published', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ${p.f ? 1 : 0}, ${index}, ${q(p.en)}, ${q(`${p.en} - ${p.d}`)}, ${q(`${p.en}, ${p.bn}`)}) ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, short_description = excluded.short_description, status = 'published', is_featured = excluded.is_featured, sort_order = excluded.sort_order, seo_title = excluded.seo_title, seo_description = excluded.seo_description, seo_keywords = excluded.seo_keywords`)
  if (p.v.length > 1) add(`INSERT OR IGNORE INTO product_options (product_id, option_id, position) VALUES (${q(pid)}, 'opt-demo-size', 0)`)
  p.v.forEach(([unit, qty, price, compare, stock], i) => {
    const vid = `demo-v-${p.k}-${i}`
    const serial = String(index * 10 + i).padStart(4, "0")
    const cost = poisha(price * 0.78)
    add(`INSERT INTO variants (id, product_id, sku, barcode, price, compare_at_price, cost_price, unit_id, unit_quantity, stock_quantity, low_stock_threshold, image_id, status, position) VALUES (${q(vid)}, ${q(pid)}, ${q(`DEMO-${serial}`)}, ${q(`8990000${serial}${String(index % 7)}`.slice(0, 13).padEnd(13, "0"))}, ${poisha(price)}, ${n(compare === null ? null : poisha(compare))}, ${cost}, ${q(unit)}, ${qty}, ${stock}, 10, ${q(imgId)}, 'active', ${i}) ON CONFLICT(id) DO UPDATE SET sku = excluded.sku, barcode = excluded.barcode, price = excluded.price, compare_at_price = excluded.compare_at_price, cost_price = excluded.cost_price, unit_id = excluded.unit_id, unit_quantity = excluded.unit_quantity, image_id = excluded.image_id, position = excluded.position, status = 'active', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
    if (stock > 0) add(`INSERT OR IGNORE INTO stock_movements (id, variant_id, delta, reason, note) VALUES (${q(`demo-mv-${vid}`)}, ${q(vid)}, ${stock}, 'count', 'Demo opening balance')`)
    if (p.v.length > 1) {
      const [symBn, symEn] = unitSymbol[unit]
      const ov = `demo-ov-${String(qty).replace(".", "_")}-${unit.replace("unit-", "")}`
      add(`INSERT OR IGNORE INTO option_values (id, option_id, label_bn, label_en, sort_order) VALUES (${q(ov)}, 'opt-demo-size', ${q(`${bnDigits(qty)} ${symBn}`)}, ${q(`${qty} ${symEn}`)}, ${i})`)
      add(`INSERT OR IGNORE INTO variant_option_values (variant_id, option_id, option_value_id) VALUES (${q(vid)}, 'opt-demo-size', ${q(ov)})`)
    }
  })
})
// Pre-existing local products (prod-1 .. prod-18) get a photo too.
for (const [pid, img] of Object.entries(existingProductImages)) {
  add(`INSERT INTO product_images (id, product_id, url, alt_text, sort_order, is_primary) SELECT ${q(`demo-img-${pid}`)}, ${q(pid)}, ${q(MEDIA(img))}, name, 0, 1 FROM products WHERE id = ${q(pid)} AND NOT EXISTS (SELECT 1 FROM product_images WHERE product_id = ${q(pid)} AND id <> ${q(`demo-img-${pid}`)}) ON CONFLICT(id) DO UPDATE SET url = excluded.url`)
}

/* --------------------------------------------------------------- collections */
collectionDefs.forEach((c, index) => {
  add(`INSERT INTO collections (id, slug, title_bn, title_en, description_bn, description_en, kind, match_mode, default_sort, status, sort_order, show_on_home) VALUES (${q(`demo-col-${c.slug}`)}, ${q(c.slug)}, ${q(c.bn)}, ${q(c.en)}, ${q(c.dBn)}, ${q(c.dEn)}, 'manual', 'all', 'manual', 'active', ${index}, 1) ON CONFLICT(slug) DO UPDATE SET title_bn = excluded.title_bn, title_en = excluded.title_en, description_bn = excluded.description_bn, description_en = excluded.description_en, status = 'active', sort_order = excluded.sort_order, show_on_home = 1, starts_on = NULL, ends_on = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
  add(`DELETE FROM collection_products WHERE collection_id = (SELECT id FROM collections WHERE slug = ${q(c.slug)})`)
  c.members.forEach((member, position) => {
    const pid = productIdByKey.get(member) ?? member
    add(`INSERT INTO collection_products (collection_id, product_id, position) VALUES ((SELECT id FROM collections WHERE slug = ${q(c.slug)}), ${q(pid)}, ${position})`)
  })
})

/* ------------------------------------------------------------ home page etc. */
const t = (bn, en) => ({ bn, en })
const sections = {
  usp: {
    enabled: true,
    items: [
      { icon: "truck", title: t("দ্রুত ডেলিভারি", "Fast delivery"), text: t("ঢাকায় ৬০ মিনিটে", "Within 60 minutes in Dhaka") },
      { icon: "leaf", title: t("১০০% তাজা", "100% fresh"), text: t("প্রতিদিন সকালে সংগ্রহ", "Picked every morning") },
      { icon: "refresh", title: t("সহজ রিটার্ন", "Easy returns"), text: t("পছন্দ না হলে ফেরত", "Not happy? Send it back") },
      { icon: "headset", title: t("সহায়তা", "Support"), text: t("সকাল ৮টা থেকে রাত ১০টা", "8 am to 10 pm every day") },
    ],
  },
  banners: [
    { image: MEDIA("banner-eid"), alt: t("ঈদের সেমাই ও মিষ্টির অফার", "Eid semai and sweets offer"), href: "/products?collection=eid-offers" },
    { image: MEDIA("banner-fresh"), alt: t("আজকের তাজা সবজি", "Fresh vegetables today"), href: "/products?collection=fresh-today" },
    { image: MEDIA("banner-fish"), alt: t("তাজা মাছ", "Fresh fish"), href: "/products?category=fish-meat" },
  ],
  slides: [
    { image: MEDIA("hero-1"), alt: t("সবজির বাজার", "Vegetable market"), badge: t("১০০% তাজা", "100% fresh"), title: t("প্রতিদিনের তাজা বাজার", "Fresh groceries every day"), subtitle: t("সকালে সংগ্রহ, দুপুরের আগে আপনার দরজায়", "Picked in the morning, at your door by noon"), ctaLabel: t("কেনাকাটা করুন", "Shop now"), ctaHref: "/products?category=vegetables-fruits" },
    { image: MEDIA("hero-2"), alt: t("তাজা ফলের ঝুড়ি", "Basket of fresh fruit"), badge: t("মৌসুমি ফল", "Seasonal fruit"), title: t("রসালো ফল, সেরা দামে", "Juicy fruit at great prices"), subtitle: t("আম, কলা, আপেল ও আরও অনেক কিছু", "Mango, banana, apple and more"), ctaLabel: t("ফল দেখুন", "See fruit"), ctaHref: "/products?category=fruits" },
    { image: MEDIA("hero-3"), alt: t("মুদি বাজারের ঝুড়ি", "Grocery basket"), badge: t("ঈদ অফার", "Eid offers"), title: t("ঈদের বাজার এখন সহজ", "Eid shopping made easy"), subtitle: t("সেমাই, চিনি, ঘি ও মাংসে বিশেষ ছাড়", "Special prices on semai, sugar, ghee and meat"), ctaLabel: t("অফার দেখুন", "View offers"), ctaHref: "/products?collection=eid-offers" },
  ],
}
add(`INSERT INTO storefront_homepage (id, announcement_enabled, announcement_text, announcement_href, hero_badge, hero_title, hero_subtitle, free_delivery_text, hero_cta_label, hero_cta_href, sections_json) VALUES (1, 1, ${q("ঈদ অফার চলছে! ১,০০০ টাকার ওপরে ফ্রি ডেলিভারি")}, '/products?collection=eid-offers', ${q("১০০% তাজা")}, ${q("প্রতিদিনের তাজা বাজার")}, ${q("সেরা দামে সেরা পণ্য, আপনার দরজায়")}, ${q("১,০০০৳+ অর্ডারে ফ্রি ডেলিভারি")}, ${q("কেনাকাটা করুন")}, '/products?category=vegetables-fruits', ${q(JSON.stringify(sections))}) ON CONFLICT(id) DO UPDATE SET announcement_enabled = 1, announcement_text = excluded.announcement_text, announcement_href = excluded.announcement_href, hero_badge = excluded.hero_badge, hero_title = excluded.hero_title, hero_subtitle = excluded.hero_subtitle, free_delivery_text = excluded.free_delivery_text, hero_cta_label = excluded.hero_cta_label, hero_cta_href = excluded.hero_cta_href, sections_json = excluded.sections_json, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
add(`DELETE FROM storefront_nav_categories`)
;["cat-veg", "cat-rice", "cat-dairy", "cat-fish", "cat-bak"].forEach((id, position) => add(`INSERT INTO storefront_nav_categories (category_id, position) VALUES (${q(id)}, ${position})`))
add(`INSERT INTO store_profile (id, name, hotline, email, address, city, country, whatsapp, about, mission, vision) VALUES (1, 'Sosthirbazar', '01700000000', 'hello@sosthirbazar.example', ${q("বাড়ি ১২, রোড ৫, ধানমন্ডি, ঢাকা ১২০৫")}, 'Dhaka', 'Bangladesh', '01700000000', ${q("আমরা প্রতিদিনের তাজা বাজার আপনার দরজায় পৌঁছে দিই। কৃষকের ক্ষেত থেকে সরাসরি সংগ্রহ করা সবজি, মাছ, মাংস ও মুদি পণ্য এক জায়গায়।")}, ${q("সাশ্রয়ী দামে তাজা ও নিরাপদ পণ্য প্রতিটি ঘরে পৌঁছে দেওয়া।")}, ${q("বাংলাদেশের সবচেয়ে বিশ্বস্ত অনলাইন বাজার হওয়া।")}) ON CONFLICT(id) DO UPDATE SET hotline = excluded.hotline, email = excluded.email, address = excluded.address, city = excluded.city, whatsapp = excluded.whatsapp, about = excluded.about, mission = excluded.mission, vision = excluded.vision, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
add(`DELETE FROM store_social_links`)
for (const [platform, url] of [["facebook", "https://www.facebook.com/sosthirbazar.demo"], ["instagram", "https://www.instagram.com/sosthirbazar.demo"], ["youtube", "https://www.youtube.com/@sosthirbazar-demo"]]) add(`INSERT INTO store_social_links (platform, url) VALUES (${q(platform)}, ${q(url)})`)
add(`INSERT INTO store_seo (id, site_title, meta_description, og_image_url, keywords) VALUES (1, ${q("স্বস্তির বাজার | তাজা গ্রোসারি")}, ${q("তাজা সবজি, ফল, মাছ, মাংস, চাল, ডাল ও মুদি পণ্য - ঢাকায় দ্রুত হোম ডেলিভারি।")}, ${q(MEDIA("hero-1"))}, 'grocery, fresh vegetables, fish, rice, dhaka, online bazar') ON CONFLICT(id) DO UPDATE SET site_title = excluded.site_title, meta_description = excluded.meta_description, og_image_url = excluded.og_image_url, keywords = excluded.keywords, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)

for (const [id, name, fee, free, minutes] of [
  ["zone-dhanmondi", "ধানমন্ডি ও কলাবাগান", 50, 1000, 45], ["zone-mirpur", "মিরপুর ও পল্লবী", 60, 1000, 60], ["zone-uttara", "উত্তরা", 70, 1200, 75],
  ["zone-gulshan", "গুলশান, বনানী ও বারিধারা", 60, 1000, 50], ["zone-mohammadpur", "মোহাম্মদপুর ও লালমাটিয়া", 50, 1000, 45], ["zone-motijheel", "মতিঝিল ও পুরান ঢাকা", 60, 1000, 60],
  ["zone-badda", "বাড্ডা ও রামপুরা", 60, 1000, 60], ["zone-wari", "ওয়ারী ও গেন্ডারিয়া", 60, 1000, 60],
]) add(`INSERT INTO delivery_zones (id, name, city, delivery_fee, free_delivery_threshold, estimated_minutes, status) VALUES (${q(id)}, ${q(name)}, 'Dhaka', ${poisha(fee)}, ${poisha(free)}, ${minutes}, 'active') ON CONFLICT(id) DO UPDATE SET name = excluded.name, delivery_fee = excluded.delivery_fee, free_delivery_threshold = excluded.free_delivery_threshold, estimated_minutes = excluded.estimated_minutes, status = 'active'`)

add(`UPDATE payment_methods SET enabled = 1 WHERE code = 'cod'`)
for (const [code, number, bn, en] of [
  ["bkash", "01700000000", "বিকাশ", "bKash"], ["nagad", "01800000000", "নগদ", "Nagad"],
]) add(`UPDATE payment_methods SET merchant_number = ${q(number)}, account_type = 'personal', instructions_bn = ${q(`${bn} অ্যাপে "Send Money" দিয়ে মোট টাকা পাঠান এবং ট্রানজেকশন আইডি দিন।`)}, instructions_en = ${q(`Use "Send Money" in the ${en} app, then enter the transaction ID.`)}, enabled = 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE code = ${q(code)}`)

/* ----------------------------------------------------------------------- run */
const sqlFile = join(tmpdir(), "bagdad-seed-demo.sql")
writeFileSync(sqlFile, `${sql.join("\n")}\n`)
console.log(`Generated ${sql.length} statements -> ${sqlFile}`)
if (args.has("--dry-run")) process.exit(0)

const wrangler = (argv, opts = {}) => execFileSync("pnpm", ["exec", "wrangler", ...argv], { cwd: apiDir, stdio: opts.quiet ? "pipe" : "inherit" })

if (!args.has("--skip-images")) {
  const dir = join(here, "images")
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".webp")) : []
  console.log(`Uploading ${files.length} images to ${BUCKET}...`)
  const queue = [...files]
  const worker = async () => {
    while (queue.length > 0) {
      const file = queue.shift()
      await new Promise((resolve, reject) => {
        const child = spawn("pnpm", ["exec", "wrangler", "r2", "object", "put", `${BUCKET}/demo/${file}`, ...target, "--file", join(dir, file), "--content-type", "image/webp"], { cwd: apiDir, stdio: "ignore" })
        child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`upload failed: ${file}`))))
      })
    }
  }
  // Local: sequential, concurrent wrangler processes lock the local R2 sqlite store. Remote: a few in parallel.
  await Promise.all(Array.from({ length: REMOTE ? 6 : 1 }, worker))
}

console.log(`Applying SQL to ${DB}...`)
wrangler(["d1", "execute", DB, ...target, "--yes", "--file", sqlFile])
console.log("Done.")
