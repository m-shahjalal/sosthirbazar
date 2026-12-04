import type { TrackEventName, TrackItem } from "./types";

/** Whole taka, as the shop shows them; avoids 0.1 + 0.2 style float noise in a total. */
export function itemsValue(items: TrackItem[]): number {
  return Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
}

export function itemCount(items: TrackItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export const GA4_EVENT: Record<Exclude<TrackEventName, "PageView">, string> = {
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Purchase: "purchase",
  Search: "search",
  AddPaymentInfo: "add_payment_info",
  AddToWishlist: "add_to_wishlist",
  CompleteRegistration: "sign_up",
};

export const TIKTOK_EVENT: Record<Exclude<TrackEventName, "PageView">, string> = {
  ViewContent: "ViewContent",
  AddToCart: "AddToCart",
  InitiateCheckout: "InitiateCheckout",
  Purchase: "CompletePayment",
  Search: "Search",
  AddPaymentInfo: "AddPaymentInfo",
  AddToWishlist: "AddToWishlist",
  CompleteRegistration: "CompleteRegistration",
};

/** GA4 ecommerce items. The same list is used for gtag and the GTM dataLayer. */
export function toGa4Items(items: TrackItem[]) {
  return items.map((item) => ({
    item_id: item.id,
    ...(item.name ? { item_name: item.name } : {}),
    ...(item.variant ? { item_variant: item.variant } : {}),
    price: item.price,
    quantity: item.quantity,
  }));
}

export function ga4Params(event: Exclude<TrackEventName, "PageView">, items: TrackItem[], value: number, currency: string, transactionId?: string, searchString?: string) {
  if (event === "Search") return { search_term: searchString ?? "" };
  if (event === "CompleteRegistration") return { method: "otp" };
  return { currency, value, ...(event === "Purchase" && transactionId ? { transaction_id: transactionId } : {}), items: toGa4Items(items) };
}

/** Parameters of a Meta standard event. Pure, shared by the browser pixel and (field for field) the Conversions API. */
export function metaParams(event: TrackEventName, items: TrackItem[], value: number, currency: string, orderId?: string, searchString?: string) {
  if (event === "PageView") return {};
  if (event === "CompleteRegistration") return { status: true };
  if (event === "Search") return { ...(searchString ? { search_string: searchString } : {}), content_type: "product" };
  return {
    content_type: "product",
    content_ids: [...new Set(items.map((item) => item.id))],
    contents: items.map((item) => ({ id: item.id, quantity: item.quantity, item_price: item.price })),
    ...(items.length === 1 && items[0]?.name ? { content_name: items[0].name } : {}),
    num_items: itemCount(items),
    value,
    currency,
    ...(event === "Purchase" && orderId ? { order_id: orderId } : {}),
  };
}

export function tiktokParams(items: TrackItem[], value: number, currency: string) {
  return {
    contents: items.map((item) => ({
      content_id: item.id,
      content_type: "product",
      ...(item.name ? { content_name: item.name } : {}),
      quantity: item.quantity,
      price: item.price,
    })),
    value,
    currency,
  };
}
