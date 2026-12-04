import { describe, expect, it } from "vitest";

import { clearDraft, loadDraft, saveDraft, type CheckoutDraft } from "./checkout-draft";

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};
const draft: CheckoutDraft = {
  name: "Karim",
  phone: "01712345678",
  zoneId: "z1",
  address: "House 5",
  landmark: "",
  notes: "",
  methodCode: "bkash",
  senderNumber: "01812345678",
  transactionId: "ABC123",
};

describe("checkout draft", () => {
  it("round trips and clears", () => {
    const store = memory();
    expect(loadDraft(store)).toBeNull();
    saveDraft(draft, store);
    expect(loadDraft(store)).toEqual(draft);
    clearDraft(store);
    expect(loadDraft(store)).toBeNull();
  });
  it("ignores garbage and non string fields", () => {
    const store = memory();
    store.setItem("storefront-checkout-draft-v1", "{nope");
    expect(loadDraft(store)).toBeNull();
    store.setItem("storefront-checkout-draft-v1", JSON.stringify({ name: 5, phone: "017", extra: "x" }));
    expect(loadDraft(store)).toEqual({ phone: "017" });
  });
  it("works without a store", () => {
    expect(loadDraft(null)).toBeNull();
    expect(() => saveDraft(draft, null)).not.toThrow();
  });
});
