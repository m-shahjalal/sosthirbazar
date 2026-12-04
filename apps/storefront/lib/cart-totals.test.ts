import { describe, expect, it } from "vitest";

import { cartEstimate, quoteFromZones } from "./cart-totals";
import type { DeliveryZone } from "./storefront-api";

const zone = (id: string, deliveryFee: number, freeDeliveryThreshold: number): DeliveryZone => ({
  id,
  name: id,
  city: "Dhaka",
  deliveryFee,
  freeDeliveryThreshold,
  estimatedMinutes: 45,
});
const zones = [zone("a", 50, 1000), zone("b", 80, 1500)];

describe("quoteFromZones", () => {
  it("uses the chosen zone exactly", () => {
    expect(quoteFromZones(zones, "b")).toEqual({ fee: 80, freeThreshold: 1500, exact: true });
  });
  it("falls back to the cheapest fee and the highest threshold", () => {
    expect(quoteFromZones(zones)).toEqual({ fee: 50, freeThreshold: 1500, exact: false });
    expect(quoteFromZones(zones, "gone")).toMatchObject({ exact: false });
  });
  it("is null without zones", () => {
    expect(quoteFromZones([])).toBeNull();
  });
});

describe("cartEstimate", () => {
  it("charges the quoted fee under the threshold", () => {
    expect(cartEstimate(400, { fee: 50, freeThreshold: 1000, exact: false })).toEqual({
      deliveryFee: 50,
      total: 450,
      remainingForFree: 600,
      progressPercent: 40,
      exact: false,
    });
  });
  it("is free at the threshold and for an empty cart", () => {
    const quote = { fee: 50, freeThreshold: 1000, exact: false };
    expect(cartEstimate(1000, quote)).toMatchObject({ deliveryFee: 0, total: 1000, remainingForFree: 0, progressPercent: 100, exact: true });
    expect(cartEstimate(0, quote).deliveryFee).toBe(0);
    expect(cartEstimate(2500, quote).progressPercent).toBe(100);
  });
  it("shows no fee without a quote", () => {
    expect(cartEstimate(400, null)).toMatchObject({ deliveryFee: null, total: 400, remainingForFree: null });
  });
});
