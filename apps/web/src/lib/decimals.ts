/** The API rejects money with more than 2 decimal places. */
export function hasMaxTwoDecimals(value: number | null): boolean {
  if (value === null) return true
  const cents = value * 100
  return Math.abs(cents - Math.round(cents)) < 1e-6
}
