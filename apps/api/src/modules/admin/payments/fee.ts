import type { PaymentFeeType } from "../../../database/schema"

/**
 * The optional fee of a manual payment method, in paisa. `fixed` is a paisa amount, `percent` is basis
 * points (150 = 1.5 percent) of the base, rounded half up to a whole paisa. `none` is 0: the store absorbs
 * the method's own charge. The base is the order total before the fee (subtotal - discount + delivery).
 */
export function paymentFee(base: number, type: PaymentFeeType, value: number): number {
  if (type === "fixed") return value
  if (type === "percent") return Math.floor((base * value + 5000) / 10000)
  return 0
}

/** The percent shown to people (1.5) from the stored basis points (150), and back. */
export const basisPointsToPercent = (basisPoints: number): number => basisPoints / 100
export const percentToBasisPoints = (percent: number): number => Math.round(percent * 100)
