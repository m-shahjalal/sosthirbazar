import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/** WCAG 2.x contrast helpers over the colour tokens declared in app/globals.css. */

const here = dirname(fileURLToPath(import.meta.url))
export const globalsPath = join(here, "..", "app", "globals.css")

/** `--color-name: #rrggbb` declarations inside the @theme block, as name -> hex. Names are without the `--color-` prefix. */
export function readColorTokens(css: string = readFileSync(globalsPath, "utf8")): Record<string, string> {
  const theme = css.match(/@theme\s*\{([\s\S]*?)\n\}/)?.[1] ?? ""
  const tokens: Record<string, string> = {}
  for (const match of theme.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) tokens[match[1] as string] = (match[2] as string).toLowerCase()
  return tokens
}

function channel(value: number): number {
  const s = value / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

export type Pair = { fg: string; bg: string; min: 4.5 | 3; use: string }

/**
 * Every foreground on background combination the storefront uses with tokens. 4.5 is AA for body text, 3 is AA for large
 * text (18px bold or 24px), icons, borders of controls and focus rings. `white` and `black` are literal.
 */
export const pairs: Pair[] = [
  { fg: "ink", bg: "surface", min: 4.5, use: "body text on the page background" },
  { fg: "ink", bg: "surface-card", min: 4.5, use: "body text on cards" },
  { fg: "ink-muted", bg: "surface", min: 4.5, use: "secondary text on the page background" },
  { fg: "ink-muted", bg: "surface-card", min: 4.5, use: "secondary text on cards" },
  { fg: "brand-strong", bg: "surface-card", min: 4.5, use: "green text on white" },
  { fg: "brand-strong", bg: "surface", min: 4.5, use: "green text on the page background" },
  { fg: "brand-strong", bg: "brand-tint", min: 4.5, use: "green text on a tinted area" },
  { fg: "brand-strong", bg: "emerald-100", min: 4.5, use: "green text on a pill" },
  { fg: "brand-stronger", bg: "emerald-100", min: 4.5, use: "darker green text on a pill" },
  { fg: "emerald-800", bg: "emerald-100", min: 4.5, use: "badge text" },
  { fg: "emerald-700", bg: "emerald-50", min: 4.5, use: "status text" },
  { fg: "white", bg: "brand-strong", min: 4.5, use: "primary button label" },
  { fg: "white", bg: "brand-stronger", min: 4.5, use: "primary button hover and the cart badge" },
  { fg: "white", bg: "emerald-800", min: 4.5, use: "dark green surfaces" },
  { fg: "accent", bg: "surface-card", min: 4.5, use: "offer text on white" },
  { fg: "accent", bg: "accent-tint", min: 4.5, use: "offer text on its tint" },
  { fg: "white", bg: "accent-fill", min: 3, use: "offer badge (bold, 14px and up) on the orange fill" },
  { fg: "danger-700", bg: "danger-50", min: 4.5, use: "error text on its tint" },
  { fg: "danger-600", bg: "surface-card", min: 4.5, use: "error text on white" },
  { fg: "brand", bg: "surface-card", min: 3, use: "logo green icons and large fills on white" },
  { fg: "brand-strong", bg: "surface-card", min: 3, use: "focus ring on white" },
  { fg: "brand-strong", bg: "surface", min: 3, use: "focus ring on the page background" },
  { fg: "ink-muted", bg: "line", min: 3, use: "muted text next to borders" },
]

export function resolve(name: string, tokens: Record<string, string>): string {
  if (name === "white") return "#ffffff"
  if (name === "black") return "#000000"
  const hex = tokens[name]
  if (!hex) throw new Error(`Unknown colour token: ${name}`)
  return hex
}
