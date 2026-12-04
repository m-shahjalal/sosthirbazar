/** The delivery estimate shown in the cart; the real fee comes from the zone chosen at checkout. */
export const FREE_DELIVERY_THRESHOLD = 1000;
export const DEFAULT_DELIVERY_FEE = 60;

export function cartEstimate(subtotal: number) {
  const free = subtotal >= FREE_DELIVERY_THRESHOLD || subtotal === 0;
  const deliveryFee = free ? 0 : DEFAULT_DELIVERY_FEE;
  return {
    deliveryFee,
    total: subtotal + deliveryFee,
    remainingForFree: Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal),
    progressPercent: Math.min(100, Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100)),
  };
}
