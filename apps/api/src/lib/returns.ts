/**
 * Money rules of returns, in integer paisa and independent of the database.
 *
 * The order discount is spread over the lines in proportion to their value (half up, the last line by id takes the
 * remainder, so the shares add up to the discount exactly). A returned unit refunds its price less its share of the
 * line's discount, rounded half up on the cumulative returned quantity, so several partial returns of one line add
 * up to the same amount as one return. The delivery fee and the payment fee are refunded only by the return that
 * brings every unit of every line back.
 */

export interface SoldLine {
  id: string
  quantity: number
  unitPrice: number
}

/** a / b rounded half up, for non negative integers. */
export function divRoundHalfUp(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b))
}

/** Each line's share of the order discount (paisa), by line id. */
export function discountShares(lines: readonly SoldLine[], discountAmount: number): Map<string, number> {
  const ordered = [...lines].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const subtotal = ordered.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  const shares = new Map<string, number>()
  let given = 0
  ordered.forEach((line, index) => {
    const share = index === ordered.length - 1 ? discountAmount - given : subtotal === 0 ? 0 : divRoundHalfUp(discountAmount * line.quantity * line.unitPrice, subtotal)
    shares.set(line.id, share)
    given += share
  })
  return shares
}

/** The part of a line's discount share that belongs to `returned` of its `quantity` units (cumulative, half up). */
export function returnedShare(lineShare: number, quantity: number, returned: number): number {
  return returned >= quantity ? lineShare : divRoundHalfUp(lineShare * returned, quantity)
}

/** What `returned` units of a line are worth to the customer: price less their share of the discount. */
export function returnedValue(line: SoldLine, lineShare: number, returned: number): number {
  return returned * line.unitPrice - returnedShare(lineShare, line.quantity, returned)
}

export interface RefundInput {
  lines: readonly SoldLine[]
  discountAmount: number
  deliveryFee: number
  paymentFee: number
  /** Units of each line returned before this return. */
  returnedBefore: ReadonlyMap<string, number>
  /** Units returned now (line id and quantity). */
  returning: readonly { id: string; quantity: number }[]
}

export interface RefundSuggestion {
  /** Lines only, after the discount share. */
  linesAmount: number
  /** True when, with this return, every unit of every line has been returned. */
  wholeOrder: boolean
  /** Lines, plus the delivery fee and the payment fee on a whole-order return. */
  suggested: number
}

export function suggestRefund(input: RefundInput): RefundSuggestion {
  const shares = discountShares(input.lines, input.discountAmount)
  const now = new Map(input.returning.map((item) => [item.id, item.quantity]))
  let linesAmount = 0
  let wholeOrder = true
  for (const line of input.lines) {
    const before = input.returnedBefore.get(line.id) ?? 0
    const adding = now.get(line.id) ?? 0
    const share = shares.get(line.id) ?? 0
    linesAmount += returnedValue(line, share, before + adding) - returnedValue(line, share, before)
    if (before + adding < line.quantity) wholeOrder = false
  }
  return { linesAmount, wholeOrder, suggested: linesAmount + (wholeOrder ? input.deliveryFee + input.paymentFee : 0) }
}

export type ReturnError = "empty" | "unknown_line" | "duplicate_line" | "too_many" | "bad_quantity"

/** Rules that need no database: at least one line, each line once, quantity at least 1 and within what is left. */
export function checkReturn(
  lines: readonly SoldLine[],
  returnedBefore: ReadonlyMap<string, number>,
  items: readonly { id: string; quantity: number }[],
): { error: ReturnError; id?: string } | null {
  if (items.length === 0) return { error: "empty" }
  const byId = new Map(lines.map((line) => [line.id, line]))
  const seen = new Set<string>()
  for (const item of items) {
    const line = byId.get(item.id)
    if (!line) return { error: "unknown_line", id: item.id }
    if (seen.has(item.id)) return { error: "duplicate_line", id: item.id }
    seen.add(item.id)
    if (!Number.isInteger(item.quantity) || item.quantity < 1) return { error: "bad_quantity", id: item.id }
    if (item.quantity + (returnedBefore.get(item.id) ?? 0) > line.quantity) return { error: "too_many", id: item.id }
  }
  return null
}
