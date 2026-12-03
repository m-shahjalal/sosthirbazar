export type StockLevel = "in" | "low" | "out"

/** Reasons a person can pick. Order-driven reasons (order, cancel, refund) only appear in the history. */
export const manualReasons = ["received", "damaged", "expired", "correction", "count"] as const
export type ManualReason = (typeof manualReasons)[number]

export const maxNoteLength = 500

/** The API's rule: out at 0 or less, low up to the variant's threshold, otherwise in. */
export function stockLevelOf(quantity: number, threshold: number): StockLevel {
  if (quantity <= 0) return "out"
  return quantity <= threshold ? "low" : "in"
}

/** Width of the stock bar in the products list: full at four times the default threshold. */
export const meterFullAt = 40

export function downloadCsv(name: string, csv: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

export type AdjustmentProblem = "reason" | "number" | "sign" | "below_zero" | "unchanged"

/**
 * What a person typed for one variant, checked before the request (the API checks the same rules again).
 * With the reason "count" the number is the counted quantity (0 or more); with any other reason it is the
 * change (not 0; received must be positive, damaged and expired negative). A result below zero is only
 * allowed for a variant that continues selling.
 */
export function checkAdjustment(input: {
  reason: ManualReason | ""
  value: number | null
  onHand: number
  continueSelling: boolean
}): AdjustmentProblem | null {
  const { reason, value, onHand, continueSelling } = input
  if (!reason) return "reason"
  if (value === null || !Number.isInteger(value)) return "number"
  if (reason === "count") {
    if (value < 0) return "below_zero"
    return value === onHand ? "unchanged" : null
  }
  if (value === 0) return "number"
  if (reason === "received" && value < 0) return "sign"
  if ((reason === "damaged" || reason === "expired") && value > 0) return "sign"
  if (onHand + value < 0 && !continueSelling) return "below_zero"
  return null
}

/** The change a typed value means for a variant: the count minus on hand, or the value itself. */
export const deltaOf = (reason: ManualReason, value: number, onHand: number) => (reason === "count" ? value - onHand : value)
