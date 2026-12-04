import { describe, expect, it } from "vitest";
import { metaParams } from "./items";
import { firstPurchaseReport, isBotUserAgent, noTrackFlag } from "./suppress";

function memoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("purchase reported once", () => {
  it("lets an order number through the first time only", () => {
    const storage = memoryStorage();
    expect(firstPurchaseReport("SB-261204-ABCDEF", storage)).toBe(true);
    expect(firstPurchaseReport("SB-261204-ABCDEF", storage)).toBe(false);
    expect(firstPurchaseReport("SB-261204-ZZZZZZ", storage)).toBe(true);
  });
  it("does not block when storage is unavailable", () => {
    expect(firstPurchaseReport("SB-1", null)).toBe(true);
  });
});

describe("staff and bots", () => {
  it("?notrack=1 sticks until ?notrack=0", () => {
    const storage = memoryStorage();
    expect(noTrackFlag("", storage)).toBe(false);
    expect(noTrackFlag("?notrack=1", storage)).toBe(true);
    expect(noTrackFlag("", storage)).toBe(true);
    expect(noTrackFlag("?notrack=0", storage)).toBe(false);
    expect(noTrackFlag("", storage)).toBe(false);
  });
  it("recognises crawlers", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; bingbot/2.0)")).toBe(true);
    expect(isBotUserAgent("facebookexternalhit/1.1")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1")).toBe(false);
  });
});

describe("Meta parameters of the other standard events", () => {
  const items = [{ id: "p1", name: "Rice", price: 650, quantity: 2 }];
  it("Search carries the term, AddPaymentInfo the cart, CompleteRegistration only a status", () => {
    expect(metaParams("Search", [], 0, "BDT", undefined, "চাল")).toEqual({ search_string: "চাল", content_type: "product" });
    expect(metaParams("AddPaymentInfo", items, 1300, "BDT")).toMatchObject({ content_type: "product", content_ids: ["p1"], contents: [{ id: "p1", quantity: 2, item_price: 650 }], num_items: 2, value: 1300, currency: "BDT" });
    expect(metaParams("CompleteRegistration", [], 0, "BDT")).toEqual({ status: true });
    expect(metaParams("AddToWishlist", items, 650, "BDT")).toMatchObject({ content_ids: ["p1"], currency: "BDT" });
  });
});
