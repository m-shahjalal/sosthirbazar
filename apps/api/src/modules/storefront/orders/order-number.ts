import { dhakaDate } from "../../../lib/time"

// Crockford base32 without I, L, O, U: no look-alikes, 32 symbols so a byte maps to one without bias.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

/** SB-YYMMDD-XXXXXX (Dhaka date, 6 random base32 chars). Uniqueness is enforced by the database. Orders before the rename keep their `BG-` numbers; lookup accepts both. */
export function generateOrderNumber(at: Date = new Date()): string {
  const day = dhakaDate(at).slice(2).replaceAll("-", "")
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  const suffix = Array.from(bytes, (byte) => ALPHABET[byte & 31]).join("")
  return `SB-${day}-${suffix}`
}

const bengaliDigits = "০১২৩৪৫৬৭৮৯"

/**
 * What a customer typed or pasted, as the order number it stands for: Bangla digits to ASCII, any dash to `-`, no
 * spaces, upper case. `bg 261203 rk9h8g` and `বিজি...` style input both land on the stored form.
 */
export function normalizeOrderNumber(input: string): string {
  return input
    .replace(/[০-৯]/g, (digit) => String(bengaliDigits.indexOf(digit)))
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, "")
    .toUpperCase()
}
