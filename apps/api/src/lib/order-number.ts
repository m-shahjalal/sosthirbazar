import { dhakaDate } from "./time"

// Crockford base32 without I, L, O, U: no look-alikes, 32 symbols so a byte maps to one without bias.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

/** BG-YYMMDD-XXXXXX (Dhaka date, 6 random base32 chars). Uniqueness is enforced by the database. */
export function generateOrderNumber(at: Date = new Date()): string {
  const day = dhakaDate(at).slice(2).replaceAll("-", "")
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  const suffix = Array.from(bytes, (byte) => ALPHABET[byte & 31]).join("")
  return `BG-${day}-${suffix}`
}
