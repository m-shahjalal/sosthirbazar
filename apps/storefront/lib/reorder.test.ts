import { describe, expect, it } from "vitest";

import { planReorder } from "./reorder";
import type { StorefrontProductDetail } from "./storefront-api";

const variant = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  titleBn: "",
  titleEn: "",
  price: 80,
  unitLabelBn: "১ কেজি",
  unitLabelEn: "1 kg",
  inStock: true,
  approximateWeight: false,
  continueSelling: false,
  stockQuantity: 5,
  imageUrl: null,
  ...over,
});
const product = (variants: unknown[]) => ({ productId: "p1", slug: "tomato", name: "Tomato", primaryImage: "/a.webp", variants }) as unknown as StorefrontProductDetail;
const item = (variantId: string, quantity: number, productId = "p1") => ({ id: variantId, variantId, productId, productName: "Tomato", variantTitle: null, unitLabel: "1 kg", quantity, unitPrice: 50, totalPrice: 50 * quantity });

describe("planReorder", () => {
  it("uses today's price and caps the quantity at the stock", () => {
    const plan = planReorder([item("v1", 9)], new Map([["p1", product([variant("v1")])]]));
    expect(plan.unavailable).toEqual([]);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]).toMatchObject({ quantity: 5, line: { variantId: "v1", price: 80, maxQuantity: 5 } });
  });

  it("keeps the full quantity when the variant continues selling", () => {
    const plan = planReorder([item("v1", 9)], new Map([["p1", product([variant("v1", { stockQuantity: 0, continueSelling: true })])]]));
    expect(plan.lines[0]).toMatchObject({ quantity: 9, line: { maxQuantity: null } });
  });

  it("lists items that are out of stock, removed or whose product is gone", () => {
    const plan = planReorder(
      [item("v1", 1), item("v2", 1), item("v3", 1, "p2")],
      new Map([["p1", product([variant("v1", { inStock: false, stockQuantity: 0 })])]]),
    );
    expect(plan.lines).toEqual([]);
    expect(plan.unavailable).toEqual(["Tomato", "Tomato", "Tomato"]);
  });
});
