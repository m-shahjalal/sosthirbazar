/** What the Stock in page keeps in the browser between visits, plus the paste parser. Pure, so it is unit tested. */

export interface StockInLine {
  variantId: string
  name: string
  sku: string
  onHand: number
  quantity: number | null
  /** Cost per item in taka, or null to leave the variant's cost alone. */
  unitCost: number | null
}

export interface StockInDraft {
  lines: StockInLine[]
  note: string
  savedAt: number
}

export const draftKey = "bagdad.stock-in.draft"
export const maxQuantity = 10_000_000

export function readDraft(storage: Pick<Storage, "getItem"> | undefined): StockInDraft | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(draftKey)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<StockInDraft>
    if (!Array.isArray(value.lines) || value.lines.length === 0) return null
    const lines = value.lines.filter((line): line is StockInLine => typeof line?.variantId === "string" && typeof line.name === "string")
    if (lines.length === 0) return null
    return { lines, note: typeof value.note === "string" ? value.note : "", savedAt: typeof value.savedAt === "number" ? value.savedAt : Date.now() }
  } catch {
    return null
  }
}

export function writeDraft(storage: Pick<Storage, "setItem" | "removeItem"> | undefined, draft: { lines: readonly StockInLine[]; note: string }) {
  if (!storage) return
  try {
    if (draft.lines.length === 0 && draft.note.trim() === "") storage.removeItem(draftKey)
    else storage.setItem(draftKey, JSON.stringify({ lines: draft.lines, note: draft.note, savedAt: Date.now() }))
  } catch {
    // Storage full or blocked: the draft just is not kept.
  }
}

export function clearDraft(storage: Pick<Storage, "removeItem"> | undefined) {
  try {
    storage?.removeItem(draftKey)
  } catch {
    // ignore
  }
}

/** Adds `quantity` to the line of the variant, or appends a new line. Never mutates. */
export function addToLines(lines: readonly StockInLine[], item: Omit<StockInLine, "quantity" | "unitCost">, quantity = 1): StockInLine[] {
  const found = lines.some((line) => line.variantId === item.variantId)
  if (!found) return [...lines, { ...item, quantity, unitCost: null }]
  return lines.map((line) => (line.variantId === item.variantId ? { ...line, quantity: Math.min((line.quantity ?? 0) + quantity, maxQuantity) } : line))
}

export interface PastedLine {
  code: string
  quantity: number
}

/**
 * One item per line: a barcode or SKU, then an optional whole quantity (1 or more), separated by a comma, semicolon,
 * tab or spaces. A missing or unreadable quantity means 1. Blank lines are skipped.
 */
export function parsePastedLines(text: string): PastedLine[] {
  const merged = new Map<string, number>()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const parts = line.split(/[,;\t]+|\s{2,}/).map((part) => part.trim()).filter(Boolean)
    let code = parts[0] ?? ""
    let quantityText = parts[1]
    if (parts.length === 1) {
      // "ABC-1 5": a single space between code and quantity.
      const match = /^(\S+)\s+(\d+)$/.exec(line)
      if (match) {
        code = match[1] ?? code
        quantityText = match[2]
      }
    }
    if (!code) continue
    const quantity = quantityText !== undefined && /^\d+$/.test(quantityText) ? Number(quantityText) : 1
    const safe = quantity >= 1 ? Math.min(quantity, maxQuantity) : 1
    merged.set(code, Math.min((merged.get(code) ?? 0) + safe, maxQuantity))
  }
  return [...merged].map(([code, quantity]) => ({ code, quantity }))
}
