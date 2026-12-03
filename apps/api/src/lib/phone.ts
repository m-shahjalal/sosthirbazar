const bengaliDigits = "০১২৩৪৫৬৭৮৯"

/**
 * Bangladeshi mobile number to E.164 (+8801XXXXXXXXX). Accepts 01XXXXXXXXX, 8801XXXXXXXXX,
 * +8801XXXXXXXXX, with spaces, dashes or brackets, and Bangla digits. Returns null when invalid.
 */
export function normalizePhone(input: string): string | null {
  const ascii = input.replace(/[০-৯]/g, (digit) => String(bengaliDigits.indexOf(digit)))
  const digits = ascii.replace(/[\s\-().]/g, "").replace(/^\+/, "")
  if (!/^\d+$/.test(digits)) return null
  let national: string
  if (/^01[3-9]\d{8}$/.test(digits)) national = digits.slice(1)
  else if (/^8801[3-9]\d{8}$/.test(digits)) national = digits.slice(3)
  else return null
  return `+880${national}`
}

/** The stored-phone prefix a partial search term stands for, or null when it is not phone-like. */
export function phonePrefix(input: string): string | null {
  const ascii = input.replace(/[০-৯]/g, (digit) => String(bengaliDigits.indexOf(digit)))
  const digits = ascii.replace(/[\s\-().]/g, "").replace(/^\+/, "")
  if (digits.length < 3 || !/^\d+$/.test(digits)) return null
  if (digits.startsWith("880")) return `+${digits}`
  if (digits.startsWith("0")) return `+880${digits.slice(1)}`
  return null
}
