import { describe, expect, it } from "vitest";

import { readOrderAccess, saveOrderAccess } from "./order-access";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

describe("order access", () => {
  it("is scoped to the order number", () => {
    const store = memory();
    saveOrderAccess("SB-261204-ABC123", { phone: "01712345678", etaMinutes: 45 }, store);
    expect(readOrderAccess("sb-261204-abc123", store)).toEqual({ phone: "01712345678", etaMinutes: 45 });
    expect(readOrderAccess("SB-261204-ZZZ999", store)).toBeNull();
  });
  it("is null without a store or a phone", () => {
    expect(readOrderAccess("SB-1", null)).toBeNull();
    const store = memory();
    store.setItem("storefront-order-access:SB-1", JSON.stringify({ phone: "" }));
    expect(readOrderAccess("SB-1", store)).toBeNull();
  });
});
