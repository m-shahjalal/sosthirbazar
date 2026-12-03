import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Keyboard users must always see where the focus is. This finds `outline-none` (and `outline: none`) that removes the
 * browser outline without giving a visible replacement:
 * - a utility `outline-none` or `focus:outline-none` is only fine when the same class list also has a `focus-visible:` style;
 * - `focus-visible:outline-none` is fine when it comes with a `focus-visible:` ring, border or outline;
 * - CSS `outline: none` is only fine inside `:focus:not(:focus-visible)`.
 * Run `node scripts/focus-guard.ts` (exit code 1 on a finding) or `vitest run`.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const DIRS = ["app", "components", "lib"]

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(tsx?|css)$/.test(name)) out.push(path)
  }
  return out
}

export function readSources(): Record<string, string> {
  return Object.fromEntries(DIRS.flatMap((dir) => walk(join(root, dir))).map((path) => [relative(root, path), readFileSync(path, "utf8")]))
}

export function findViolations(files: Record<string, string> = readSources()): string[] {
  const found: string[] = []
  for (const [path, source] of Object.entries(files)) {
    if (path.endsWith(".css")) {
      for (const match of source.matchAll(/([^{}]*)\{[^{}]*outline\s*:\s*none[^{}]*\}/g)) {
        if (!/:focus:not\(:focus-visible\)/.test(match[1] ?? "")) found.push(`${path}: outline: none on "${(match[1] ?? "").trim()}"`)
      }
      continue
    }
    // Every quoted string or template literal that has an outline-none utility.
    for (const match of source.matchAll(/(["'`])((?:(?!\1)[^\\]|\\.)*?)\1/g)) {
      const classes = match[2] ?? ""
      if (!/(^|[\s:])outline-none(\s|$)/.test(classes)) continue
      const tokens = classes.split(/\s+/)
      const visible = tokens.some((token) => token.startsWith("focus-visible:") && !token.endsWith("outline-none"))
      const plain = tokens.some((token) => token === "outline-none" || token === "focus:outline-none")
      if (plain || !visible) found.push(`${path}: "${classes.trim().slice(0, 80)}" removes the outline without a focus-visible style`)
    }
  }
  return found
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const violations = findViolations()
  for (const line of violations) console.error(line)
  if (violations.length > 0) process.exit(1)
  console.log("focus guard: ok")
}
