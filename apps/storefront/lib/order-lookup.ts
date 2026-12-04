import { getApiBaseUrl, type OrderDetailResponse } from "./storefront-api";

export type OrderLookup =
  | { kind: "found"; order: OrderDetailResponse }
  | { kind: "rate-limited" }
  | { kind: "not-found" }
  | { kind: "network" };

/** Looks an order up from the browser (so the API's rate limit sees the visitor). Every failure but 429 and 5xx is one answer. */
export async function lookupOrderDetail(orderNumber: string, phone: string): Promise<OrderLookup> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/storefront/orders/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(phone)}`, {
      cache: "no-store",
    });
    if (res.status === 429) return { kind: "rate-limited" };
    if (!res.ok) return res.status >= 500 ? { kind: "network" } : { kind: "not-found" };
    return { kind: "found", order: (await res.json()) as OrderDetailResponse };
  } catch {
    return { kind: "network" };
  }
}
