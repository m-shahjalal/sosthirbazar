export type TrackEventName = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "Search" | "AddPaymentInfo" | "AddToWishlist" | "CompleteRegistration";

/** One product line of an event. `id` is the product id, the same id the catalog feed and the server use. */
export interface TrackItem {
  id: string;
  name?: string;
  variant?: string;
  price: number;
  quantity: number;
}

export interface TrackPayload {
  items?: TrackItem[];
  /** Defaults to the sum of the items. A purchase passes the server's order total. */
  value?: number;
  /** Fixed for a purchase: the order number, so the browser, Meta and TikTok count it once. */
  eventId?: string;
}

/** Which providers are set up and which events are on. Built once per request from the store settings. */
export interface TrackingConfig {
  metaPixelId: string;
  googleAnalyticsId: string;
  gtmContainerId: string;
  tiktokPixelId: string;
  requireConsent: boolean;
  events: Record<TrackEventName, boolean>;
}

/** What the visitor chose. `null` means they were not asked yet. */
export type ConsentChoice = "granted" | "denied";
