const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * The same rule the API applies (apps/api/src/lib/phone.ts): a Bangladeshi mobile number is 01[3-9]XXXXXXXX,
 * also written 8801... or +8801..., with spaces, dashes, dots or brackets, and Bangla digits.
 * Returns the national form (01XXXXXXXXX), or null when the input is not one.
 */
export function normalizeBdMobile(input: string): string | null {
  const ascii = input.replace(/[০-৯]/g, (digit) => String(BN_DIGITS.indexOf(digit)));
  const digits = ascii.replace(/[\s\-().]/g, "").replace(/^\+/, "");
  if (/^01[3-9]\d{8}$/.test(digits)) return digits;
  if (/^8801[3-9]\d{8}$/.test(digits)) return digits.slice(2);
  return null;
}

export const isBdMobile = (input: string) => normalizeBdMobile(input) !== null;

/** Why a phone field is not acceptable, for choosing the message. */
export function phoneProblem(input: string): "required" | "invalid" | null {
  if (!input.trim()) return "required";
  return isBdMobile(input) ? null : "invalid";
}
