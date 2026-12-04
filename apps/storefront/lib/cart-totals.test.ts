import { describe, expect, it } from "vitest";

import { cartEstimate } from "./cart-totals";

describe("cartEstimate", () => {
  it("charges the default fee under the threshold", () => {
    expect(cartEstimate(400)).toEqual({ deliveryFee: 60, total: 460, remainingForFree: 600, progressPercent: 40 });
  });
  it("is free at the threshold and for an empty cart", () => {
    expect(cartEstimate(1000)).toMatchObject({ deliveryFee: 0, total: 1000, remainingForFree: 0, progressPercent: 100 });
    expect(cartEstimate(0).deliveryFee).toBe(0);
    expect(cartEstimate(2500).progressPercent).toBe(100);
  });
});
