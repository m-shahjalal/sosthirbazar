import { isBdMobile, phoneProblem } from "./phone";

/** The checkout fields in page order: the first one with a problem gets the focus. */
export const CHECKOUT_FIELDS = ["name", "phone", "zone", "address", "sender", "transaction"] as const;
export type CheckoutField = (typeof CHECKOUT_FIELDS)[number];

/** The element id of each field, used for focus, `aria-describedby` and labels. */
export const FIELD_IDS: Record<CheckoutField, string> = {
  name: "checkout-name",
  phone: "checkout-phone",
  zone: "checkout-zone",
  address: "checkout-address",
  sender: "checkout-sender",
  transaction: "checkout-trx",
};

export type FieldProblem = "name" | "phoneRequired" | "phoneInvalid" | "zone" | "address" | "sender" | "transaction";

export interface CheckoutValues {
  name: string;
  phone: string;
  zoneId: string;
  address: string;
  senderNumber: string;
  transactionId: string;
}

/** A TrxID as the API stores it: no spaces, upper case, 6 to 32 letters or digits. */
export const cleanTransactionId = (input: string) => input.replace(/\s+/g, "").toUpperCase();
export const isTransactionId = (input: string) => /^[A-Z0-9]{6,32}$/.test(cleanTransactionId(input));

/** The problem of one field, or null. The same limits as the API (name 2+, address 5+). */
export function fieldProblem(field: CheckoutField, values: CheckoutValues): FieldProblem | null {
  switch (field) {
    case "name":
      return values.name.trim().length >= 2 ? null : "name";
    case "phone": {
      const problem = phoneProblem(values.phone);
      return problem === "required" ? "phoneRequired" : problem === "invalid" ? "phoneInvalid" : null;
    }
    case "zone":
      return values.zoneId ? null : "zone";
    case "address":
      return values.address.trim().length >= 5 ? null : "address";
    case "sender":
      return isBdMobile(values.senderNumber) ? null : "sender";
    case "transaction":
      return isTransactionId(values.transactionId) ? null : "transaction";
  }
}

/** Every problem on the form. The payment fields only count for a manual method (bKash, Nagad). */
export function validateCheckout(values: CheckoutValues, manual: boolean): Partial<Record<CheckoutField, FieldProblem>> {
  const problems: Partial<Record<CheckoutField, FieldProblem>> = {};
  for (const field of CHECKOUT_FIELDS) {
    if (!manual && (field === "sender" || field === "transaction")) continue;
    const problem = fieldProblem(field, values);
    if (problem) problems[field] = problem;
  }
  return problems;
}

export const firstInvalidField = (problems: Partial<Record<CheckoutField, FieldProblem>>) =>
  CHECKOUT_FIELDS.find((field) => problems[field]);

/** The API takes one address string: the landmark, when there is one, goes after it. Stored data, not screen copy. */
export function combineAddress(address: string, landmark: string): string {
  const main = address.trim();
  const mark = landmark.trim();
  return mark ? `${main}, ল্যান্ডমার্ক: ${mark}` : main;
}

/** The checkout error codes of the API that have their own sentence; anything else is the generic failure. */
export type ServerProblem = "stock" | "blocked" | "invalid" | "busy" | "unavailable" | "promoInvalid" | "promoExhausted" | "promoMinOrder";

export function serverProblem(status: number, code: string | undefined): ServerProblem | null {
  if (code === "OUT_OF_STOCK" || code === "VARIANT_UNAVAILABLE") return "stock";
  if (code === "PROMO_NOT_FOUND_OR_EXPIRED") return "promoInvalid";
  if (code === "PROMO_USAGE_LIMIT_REACHED") return "promoExhausted";
  if (code === "PROMO_MIN_ORDER_NOT_MET") return "promoMinOrder";
  if (code === "FORBIDDEN" || status === 403) return "blocked";
  if (code === "PAYMENT_METHOD_UNAVAILABLE") return "unavailable";
  if (code === "BAD_REQUEST" || code === "VALIDATION_ERROR" || code === "PAYMENT_NOT_NEEDED" || status === 400 || status === 422) return "invalid";
  if (status === 409) return "busy";
  return null;
}

export type PromoMessage = { key: "promoMinOrder"; amount: number } | { key: "promoInvalid" | "promoExhausted" | "promoApplied" };

/**
 * The promo check answers with Bangla text and no reason code, so the known sentences are recognised here and shown
 * from the shop's own copy (right language, Bangla digits). Returns null for a sentence it does not know.
 */
export function parsePromoMessage(message: string): PromoMessage | null {
  const bnDigits = "০১২৩৪৫৬৭৮৯";
  const ascii = message.replace(/[০-৯]/g, (digit) => String(bnDigits.indexOf(digit)));
  const min = /^ন্যূনতম ৳([\d.]+) অর্ডারে এই কোডটি প্রযোজ্য$/.exec(ascii);
  if (min) return { key: "promoMinOrder", amount: Number(min[1]) };
  if (message === "অবৈধ বা মেয়াদোত্তীর্ণ প্রোমো কোড") return { key: "promoInvalid" };
  if (message === "এই প্রোমো কোডটির ব্যবহার সীমা শেষ হয়েছে") return { key: "promoExhausted" };
  if (message === "প্রোমো কোড সফলভাবে প্রয়োগ হয়েছে") return { key: "promoApplied" };
  return null;
}

const REASONS = {
  NOT_FOUND_OR_EXPIRED: "promoInvalid",
  USAGE_LIMIT_REACHED: "promoExhausted",
  MIN_ORDER_NOT_MET: "promoMinOrder",
} as const;

/** A promo check answer: the API's stable `reason` first, the known Bangla sentences as a fallback. */
export function promoMessageOf(result: { reason?: string; minOrderAmount?: number; message: string }): PromoMessage | null {
  const key = REASONS[result.reason as keyof typeof REASONS];
  if (key === "promoMinOrder") return { key, amount: result.minOrderAmount ?? 0 };
  if (key) return { key };
  return parsePromoMessage(result.message);
}
