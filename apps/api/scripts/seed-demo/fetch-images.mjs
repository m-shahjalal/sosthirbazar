#!/usr/bin/env node
// Downloads openly licensed demo photos from Wikimedia Commons, converts them to webp and writes ATTRIBUTION.md.
// Usage: node scripts/seed-demo/fetch-images.mjs [--force]   (needs network and `cwebp`; the result is committed)
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { imageQueries } from "./image-queries.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, "images")
const sourcesFile = join(here, "sources.json")
const force = process.argv.includes("--force")
const onlyArg = process.argv.find((a) => a.startsWith("--only="))
const only = onlyArg ? new Set(onlyArg.slice(7).split(",")) : null
mkdirSync(outDir, { recursive: true })
const sources = existsSync(sourcesFile) ? JSON.parse(readFileSync(sourcesFile, "utf8")) : {}
const used = new Set(Object.values(sources).map((s) => s.title))

const API = "https://commons.wikimedia.org/w/api.php"
const UA = "demo-seed-image-fetcher/1.0 (open-licensed demo data)"
const okLicense = (name) => /^(CC0|Public domain|PD[- ]|CC BY( |-)?(SA )?[0-9]|CC BY-SA|CC BY )/i.test(name) && !/NC|ND/i.test(name)
const badText = /painting|museum|oil on canvas|engraving|lithograph|EFTA|screenshot|woodcut|manuscript|advertisement|packaging design|Aertsen|Dean Rusk|Johnson|President|politic|Kitfo|zoo|moth|Maruca|piling|Sara Lee|herbarium|MHNT|plant 20/i
const badTitle = /\b(map|logo|flag|diagram|painting|drawing|illustration|stamp|icon|cartoon|clipart|poster|sign|menu|book|label|recipe)\b|\.svg|\.gif|\.tif|\.pdf/i
const strip = (html) => String(html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim()

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", origin: "*", ...params })}`
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { "user-agent": UA } })
    if (res.ok) return res.json()
    await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)))
  }
  throw new Error(`API failed: ${url}`)
}

async function find(q, file) {
  const params = file
    ? { action: "query", titles: file, prop: "imageinfo", iiprop: "url|extmetadata|size|mime", iiurlwidth: "900" }
    : { action: "query", generator: "search", gsrsearch: `${q} filetype:bitmap`, gsrnamespace: "6", gsrlimit: "25", prop: "imageinfo", iiprop: "url|extmetadata|size|mime", iiurlwidth: "900" }
  const data = await api(params)
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  for (const page of pages) {
    const info = page.imageinfo?.[0]
    if (!info || badTitle.test(page.title) || used.has(page.title)) continue
    if (!/^image\/(jpeg|png)$/.test(info.mime) || info.width < 700 || info.height < 450) continue
    const meta = info.extmetadata ?? {}
    const license = strip(meta.LicenseShortName?.value)
    if (!okLicense(license)) continue
    if (badText.test(`${page.title} ${strip(meta.ImageDescription?.value)} ${strip(meta.Categories?.value)}`)) continue
    return {
      title: page.title,
      page: info.descriptionurl,
      thumb: info.thumburl ?? info.url,
      license,
      licenseUrl: strip(meta.LicenseUrl?.value),
      author: strip(meta.Artist?.value).slice(0, 120) || "Unknown",
    }
  }
  return null
}

let failed = 0
for (const [key, { q, file }] of Object.entries(imageQueries)) {
  const target = join(outDir, `${key}.webp`)
  if (only ? !only.has(key) : !force && existsSync(target) && sources[key]) continue
  if (sources[key]) used.delete(sources[key].title)
  let hit
  try {
    hit = await find(q, file)
  } catch (error) {
    console.error(`API ${key}: ${error.message}`)
    failed++
    continue
  }
  if (!hit) {
    console.error(`NO MATCH ${key} (${q})`)
    failed++
    continue
  }
  const raw = join(outDir, `.${key}.src`)
  let res
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await fetch(hit.thumb, { headers: { "user-agent": UA } })
    if (res.ok) break
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
  }
  if (!res.ok) {
    console.error(`DOWNLOAD ${key} ${res.status}`)
    failed++
    continue
  }
  writeFileSync(raw, Buffer.from(await res.arrayBuffer()))
  const wide = /^(hero|banner|cov)-/.test(key)
  for (const [width, quality] of wide ? [[1200, 70], [1200, 55], [1000, 55], [900, 45]] : [[800, 74], [800, 62], [800, 50], [700, 45]]) {
    execFileSync("cwebp", ["-quiet", "-q", String(quality), "-resize", String(width), "0", raw, "-o", target])
    if (statSync(target).size <= 150_000) break
  }
  execFileSync("rm", ["-f", raw])
  used.add(hit.title)
  sources[key] = { ...hit, thumb: undefined, bytes: statSync(target).size }
  console.log(`${key}: ${hit.title} | ${hit.license} | ${statSync(target).size}`)
  writeFileSync(sourcesFile, JSON.stringify(sources, null, 2))
  await new Promise((r) => setTimeout(r, 1200))
}

const rows = Object.entries(sources)
  .filter(([key]) => imageQueries[key])
  .map(([key, s]) => `| ${key}.webp | [${s.title.replace(/^File:/, "")}](${s.page}) | ${s.author.replace(/\|/g, "/")} | ${s.license}${s.licenseUrl ? ` ([text](${s.licenseUrl}))` : ""} |`)
writeFileSync(
  join(here, "ATTRIBUTION.md"),
  `# Demo image attribution

Every image used by \`pnpm --filter @bagdad/api seed:demo\` comes from [Wikimedia Commons](https://commons.wikimedia.org) and is
licensed under CC0, public domain, CC BY or CC BY-SA (no NC or ND files are accepted). No image or text comes from a retailer.
Images were resized to webp (800 px, 1200 px for banners) by \`fetch-images.mjs\`; CC BY-SA files stay under their original license.

| Image | Source file | Author | License |
| --- | --- | --- | --- |
${rows.join("\n")}
`,
)
if (failed) process.exitCode = 1
