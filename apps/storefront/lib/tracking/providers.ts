import { GA4_EVENT, TIKTOK_EVENT, ga4Params, metaParams, tiktokParams } from "./items";
import { googleConsentSignals } from "./consent";
import type { TrackEventName, TrackItem, TrackingConfig } from "./types";

type Fn = (...args: unknown[]) => void;
type TrackWindow = Window & {
  fbq?: Fn;
  gtag?: Fn;
  dataLayer?: Record<string, unknown>[];
  ttq?: { page: Fn; track: Fn; grantConsent: Fn; revokeConsent: Fn };
};

export interface ProviderEvent {
  event: TrackEventName;
  eventId: string;
  items: TrackItem[];
  value: number;
  currency: string;
  /** The order number of a purchase. */
  orderId?: string;
  /** Search only: what the visitor typed. */
  searchString?: string;
  /** A client-side navigation; the first page load is covered by the provider's own start-up. */
  spa: boolean;
}

/** Sends one event to every browser provider that is set up. Callers have already checked consent. */
export function sendToProviders(config: TrackingConfig, e: ProviderEvent): void {
  const w = window as TrackWindow;
  try {
    if (config.metaPixelId) {
      w.fbq?.("track", e.event, e.event === "PageView" ? {} : metaParams(e.event, e.items, e.value, e.currency, e.orderId, e.searchString), { eventID: e.eventId });
    }
    if (e.event === "PageView") {
      const page = { page_location: window.location.href, page_path: window.location.pathname, page_title: document.title };
      if (config.googleAnalyticsId) w.gtag?.("event", "page_view", page);
      else if (config.gtmContainerId && e.spa) w.dataLayer?.push({ event: "page_view", ...page });
      if (config.tiktokPixelId) w.ttq?.page();
      return;
    }
    const params = ga4Params(e.event, e.items, e.value, e.currency, e.orderId, e.searchString);
    if (config.googleAnalyticsId) {
      w.gtag?.("event", GA4_EVENT[e.event], params);
    } else if (config.gtmContainerId) {
      // The previous ecommerce object is cleared first so GTM never merges two events.
      w.dataLayer?.push({ ecommerce: null });
      w.dataLayer?.push({ event: GA4_EVENT[e.event], ecommerce: params });
    }
    if (config.tiktokPixelId) w.ttq?.track(TIKTOK_EVENT[e.event], { ...tiktokParams(e.items, e.value, e.currency), ...(e.searchString ? { query: e.searchString } : {}) }, { event_id: e.eventId });
  } catch {
    // tracking must never break the shop
  }
}

/** Tells every provider what the visitor chose. Meta and TikTok queue or drop events; Google applies consent mode v2. */
export function applyConsentToProviders(config: TrackingConfig, granted: boolean): void {
  const w = window as TrackWindow;
  try {
    if (config.googleAnalyticsId || config.gtmContainerId) w.gtag?.("consent", "update", googleConsentSignals(granted));
    if (config.metaPixelId) w.fbq?.("consent", granted ? "grant" : "revoke");
    if (config.tiktokPixelId) {
      if (granted) w.ttq?.grantConsent();
      else w.ttq?.revokeConsent();
    }
  } catch {
    // tracking must never break the shop
  }
}

export interface MatchingData {
  phone?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  externalId?: string;
}

/**
 * Meta advanced matching after the pixel started: `fbq('init')` again with the same id adds the visitor's details to
 * every following event. The pixel normalises and SHA-256 hashes them itself, so only the raw values go in here.
 */
export function setAdvancedMatching(pixelId: string, data: MatchingData): void {
  const w = window as TrackWindow;
  try {
    w.fbq?.("init", pixelId, {
      ...(data.phone ? { ph: data.phone } : {}),
      ...(data.email ? { em: data.email } : {}),
      ...(data.firstName ? { fn: data.firstName } : {}),
      ...(data.lastName ? { ln: data.lastName } : {}),
      ...(data.externalId ? { external_id: data.externalId } : {}),
      country: "bd",
    });
  } catch {
    // tracking must never break the shop
  }
}
