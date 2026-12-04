import type { DeliveryZone } from "./storefront-api";

/**
 * What the cart can say about delivery. With a chosen zone it is that zone's fee and free-delivery threshold (`exact`).
 * Without one, the cheapest fee ("from") and the highest threshold, so that "free" is true wherever the order goes.
 * The real fee always comes from the zone chosen at checkout.
 */
export interface DeliveryQuote {
  fee: number;
  freeThreshold: number;
  exact: boolean;
}

export function quoteFromZones(zones: readonly DeliveryZone[], zoneId?: string | null): DeliveryQuote | null {
  const zone = zoneId ? zones.find((candidate) => candidate.id === zoneId) : undefined;
  if (zone) return { fee: zone.deliveryFee, freeThreshold: zone.freeDeliveryThreshold, exact: true };
  if (zones.length === 0) return null;
  return {
    fee: Math.min(...zones.map((candidate) => candidate.deliveryFee)),
    freeThreshold: Math.max(...zones.map((candidate) => candidate.freeDeliveryThreshold)),
    exact: false,
  };
}

export function cartEstimate(subtotal: number, quote: DeliveryQuote | null) {
  if (!quote) return { deliveryFee: null, total: subtotal, remainingForFree: null, progressPercent: 0, exact: false };
  const free = subtotal === 0 || subtotal >= quote.freeThreshold;
  const deliveryFee = free ? 0 : quote.fee;
  return {
    deliveryFee,
    total: subtotal + deliveryFee,
    remainingForFree: Math.max(0, quote.freeThreshold - subtotal),
    progressPercent: quote.freeThreshold > 0 ? Math.min(100, Math.round((subtotal / quote.freeThreshold) * 100)) : 100,
    // A free delivery is exact too: nothing is added at checkout.
    exact: quote.exact || free,
  };
}
