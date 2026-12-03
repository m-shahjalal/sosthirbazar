/**
 * A mobile banking TrxID as the customer types it ("9ab3 xk21"): trimmed, inner spaces removed, upper case.
 * The stored value is always this form, so the unique index on (provider, transaction_id) is the duplicate guard.
 * Returns null when it is not 6 to 32 letters or digits.
 */
export function normalizeTransactionId(input: string): string | null {
  const id = input.replace(/\s+/g, "").toUpperCase()
  return /^[A-Z0-9]{6,32}$/.test(id) ? id : null
}
