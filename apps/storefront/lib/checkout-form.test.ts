import { describe, expect, it } from "vitest";

import { promoMessageOf, combineAddress, firstInvalidField, parsePromoMessage, serverProblem, validateCheckout, type CheckoutValues } from "./checkout-form";

const valid: CheckoutValues = {
  name: "Karim",
  phone: "01712345678",
  zoneId: "z1",
  address: "House 5, Road 3",
  senderNumber: "01812345678",
  transactionId: "9ab3xk21",
};

describe("validateCheckout", () => {
  it("accepts a full form", () => {
    expect(validateCheckout(valid, true)).toEqual({});
  });
  it("skips the payment fields for cash on delivery", () => {
    expect(validateCheckout({ ...valid, senderNumber: "", transactionId: "" }, false)).toEqual({});
    expect(validateCheckout({ ...valid, senderNumber: "", transactionId: "" }, true)).toEqual({ sender: "sender", transaction: "transaction" });
  });
  it("names each problem", () => {
    expect(validateCheckout({ ...valid, name: " a ", phone: "", zoneId: "", address: "abcd" }, false)).toEqual({
      name: "name",
      phone: "phoneRequired",
      zone: "zone",
      address: "address",
    });
    expect(validateCheckout({ ...valid, phone: "12345" }, false)).toEqual({ phone: "phoneInvalid" });
  });
  it("finds the first invalid field in page order", () => {
    expect(firstInvalidField({ transaction: "transaction", phone: "phoneInvalid" })).toBe("phone");
    expect(firstInvalidField({})).toBeUndefined();
  });
});

describe("combineAddress", () => {
  it("adds the landmark only when there is one", () => {
    expect(combineAddress(" House 5 ", "")).toBe("House 5");
    expect(combineAddress("House 5", " Green gate ")).toBe("House 5, ল্যান্ডমার্ক: Green gate");
  });
});

describe("serverProblem", () => {
  it("maps codes to a problem and leaves the rest generic", () => {
    expect(serverProblem(409, "OUT_OF_STOCK")).toBe("stock");
    expect(serverProblem(403, "FORBIDDEN")).toBe("blocked");
    expect(serverProblem(400, "BAD_REQUEST")).toBe("invalid");
    expect(serverProblem(409, "CONFLICT")).toBe("busy");
    expect(serverProblem(500, "INTERNAL_ERROR")).toBeNull();
  });
});

describe("parsePromoMessage", () => {
  it("recognises the minimum order sentence with Latin or Bangla digits", () => {
    expect(parsePromoMessage("ন্যূনতম ৳500 অর্ডারে এই কোডটি প্রযোজ্য")).toEqual({ key: "promoMinOrder", amount: 500 });
    expect(parsePromoMessage("ন্যূনতম ৳৫০০ অর্ডারে এই কোডটি প্রযোজ্য")).toEqual({ key: "promoMinOrder", amount: 500 });
  });
  it("recognises the other known sentences and nothing else", () => {
    expect(parsePromoMessage("অবৈধ বা মেয়াদোত্তীর্ণ প্রোমো কোড")).toEqual({ key: "promoInvalid" });
    expect(parsePromoMessage("something new")).toBeNull();
  });
});

describe("promoMessageOf", () => {
  it("prefers the reason", () => {
    expect(promoMessageOf({ reason: "MIN_ORDER_NOT_MET", minOrderAmount: 500, message: "x" })).toEqual({ key: "promoMinOrder", amount: 500 });
    expect(promoMessageOf({ reason: "USAGE_LIMIT_REACHED", message: "x" })).toEqual({ key: "promoExhausted" });
    expect(promoMessageOf({ message: "অবৈধ বা মেয়াদোত্তীর্ণ প্রোমো কোড" })).toEqual({ key: "promoInvalid" });
  });
});
describe("serverProblem promo", () => {
  it("maps promo and validation codes", () => {
    expect(serverProblem(400, "PROMO_MIN_ORDER_NOT_MET")).toBe("promoMinOrder");
    expect(serverProblem(400, "VALIDATION_ERROR")).toBe("invalid");
  });
});
