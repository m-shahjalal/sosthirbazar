import type { StoreSettings } from "../storefront-api";
import type { TrackingConfig } from "./types";

/** Ids come from the admin; only a plain id is ever written into a script. */
const PIXEL_ID = /^\d{5,20}$/;
const GA_ID = /^G-[A-Za-z0-9]{4,30}$/;
const GTM_ID = /^GTM-[A-Z0-9]{4,16}$/;
const TIKTOK_ID = /^[A-Za-z0-9_-]{6,32}$/;

const valid = (pattern: RegExp, value: string) => (pattern.test(value) ? value : "");

export function trackingConfigFrom(settings: StoreSettings): TrackingConfig {
  return {
    metaPixelId: valid(PIXEL_ID, settings.metaPixelId),
    googleAnalyticsId: valid(GA_ID, settings.googleAnalyticsId),
    gtmContainerId: valid(GTM_ID, settings.gtmContainerId),
    tiktokPixelId: valid(TIKTOK_ID, settings.tiktokPixelId),
    requireConsent: settings.requireConsent,
    events: {
      PageView: settings.trackPageView,
      ViewContent: settings.trackViewContent,
      AddToCart: settings.trackAddToCart,
      InitiateCheckout: settings.trackInitiateCheckout,
      Purchase: settings.trackPurchase,
      Search: settings.trackSearch,
      AddPaymentInfo: settings.trackAddPaymentInfo,
      AddToWishlist: settings.trackAddToWishlist,
      CompleteRegistration: settings.trackCompleteRegistration,
    },
  };
}

/** True when at least one third-party tracker is set up, so there is something to ask the visitor about. */
export function hasThirdPartyTrackers(config: TrackingConfig): boolean {
  return Boolean(config.metaPixelId || config.googleAnalyticsId || config.gtmContainerId || config.tiktokPixelId);
}
