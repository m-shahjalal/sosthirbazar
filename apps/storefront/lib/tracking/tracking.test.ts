import { describe, expect, it } from "vitest";

import { fbcFrom, gaClientIdFrom, readCookie } from "./ad-context";
import { hasThirdPartyTrackers } from "./config";
import { consentCookie, consentGiven, googleConsentSignals, parseConsent, readConsentCookie, shouldAskConsent } from "./consent";
import { classifySource } from "./ids";
import { GA4_EVENT, TIKTOK_EVENT, ga4Params, itemCount, itemsValue, metaParams, tiktokParams } from "./items";
import { trackingScripts } from "./scripts";
import type { TrackItem, TrackingConfig } from "./types";

const config: TrackingConfig = {
  metaPixelId: "123456789012345",
  googleAnalyticsId: "G-ABCD1234",
  gtmContainerId: "GTM-ABC1234",
  tiktokPixelId: "CABCDEF123456",
  requireConsent: true,
  events: { PageView: true, ViewContent: true, AddToCart: true, InitiateCheckout: true, Purchase: true, Search: true, AddPaymentInfo: true, AddToWishlist: true, CompleteRegistration: true },
};
const none: TrackingConfig = { ...config, metaPixelId: "", googleAnalyticsId: "", gtmContainerId: "", tiktokPixelId: "" };

const items: TrackItem[] = [
  { id: "p1", name: "Rice", variant: "5 kg", price: 650.5, quantity: 2 },
  { id: "p2", price: 100, quantity: 1 },
];

describe("consent state", () => {
  it("reads only the two valid choices", () => {
    expect(parseConsent("granted")).toBe("granted");
    expect(parseConsent("denied")).toBe("denied");
    expect(parseConsent("yes")).toBeNull();
    expect(parseConsent(undefined)).toBeNull();
  });

  it("round-trips through the cookie", () => {
    expect(consentCookie("granted")).toContain("bg_consent=granted");
    expect(readConsentCookie("a=1; bg_consent=denied; b=2")).toBe("denied");
    expect(readConsentCookie("a=1")).toBeNull();
  });

  it("allows trackers without a choice only when the store does not ask", () => {
    expect(consentGiven({ requireConsent: true }, null)).toBe(false);
    expect(consentGiven({ requireConsent: true }, "denied")).toBe(false);
    expect(consentGiven({ requireConsent: true }, "granted")).toBe(true);
    expect(consentGiven({ requireConsent: false }, null)).toBe(true);
  });

  it("asks only when required, undecided and there is a tracker", () => {
    expect(shouldAskConsent(config, null, true)).toBe(true);
    expect(shouldAskConsent(config, "denied", true)).toBe(false);
    expect(shouldAskConsent(config, null, false)).toBe(false);
    expect(shouldAskConsent({ ...config, requireConsent: false }, null, true)).toBe(false);
    expect(hasThirdPartyTrackers(none)).toBe(false);
    expect(hasThirdPartyTrackers(config)).toBe(true);
  });

  it("maps a decision to Google consent mode v2 signals", () => {
    expect(googleConsentSignals(false)).toEqual({ ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    expect(googleConsentSignals(true).ad_user_data).toBe("granted");
  });
});

describe("provider scripts", () => {
  it("defaults every provider to denied until the visitor agrees", () => {
    const byId = Object.fromEntries(trackingScripts(config, false).map((s) => [s.id, s]));
    expect(byId["gtag-consent"]?.code).toContain("'consent','default'");
    expect(byId["gtag-consent"]?.code).toContain('"ad_storage":"denied"');
    expect(byId["meta-pixel"]?.code).toContain("fbq('consent','revoke');fbq('init','123456789012345')");
    expect(byId["tiktok-pixel"]?.code).toContain("ttq.holdConsent();ttq.load('CABCDEF123456')");
    expect(byId["ga-config"]?.code).toContain("send_page_view:false");
    expect(byId["meta-pixel"]?.code).not.toContain("fbq('track'");
  });

  it("starts granted when the visitor already agreed or the store does not ask", () => {
    const byId = Object.fromEntries(trackingScripts(config, true).map((s) => [s.id, s]));
    expect(byId["gtag-consent"]?.code).toContain('"ad_storage":"granted"');
    expect(byId["meta-pixel"]?.code).not.toContain("revoke");
    expect(byId["tiktok-pixel"]?.code).not.toContain("holdConsent();");
  });

  it("writes nothing for a provider that is not set up, and sets consent before the rest", () => {
    expect(trackingScripts(none, false)).toEqual([]);
    expect(trackingScripts({ ...none, metaPixelId: "123456789012345" }, false).map((s) => s.id)).toEqual(["meta-pixel"]);
    expect(trackingScripts(config, false)[0]?.id).toBe("gtag-consent");
  });
});

describe("item mapping", () => {
  it("totals value and quantity", () => {
    expect(itemsValue(items)).toBe(1401);
    expect(itemCount(items)).toBe(3);
    expect(itemsValue([{ id: "a", price: 0.1, quantity: 3 }])).toBe(0.3);
  });

  it("builds GA4 ecommerce params with the transaction id only for a purchase", () => {
    expect(GA4_EVENT).toEqual({ ViewContent: "view_item", AddToCart: "add_to_cart", InitiateCheckout: "begin_checkout", Purchase: "purchase", Search: "search", AddPaymentInfo: "add_payment_info", AddToWishlist: "add_to_wishlist", CompleteRegistration: "sign_up" });
    expect(ga4Params("Purchase", items, 1401, "BDT", "BG-1")).toEqual({
      currency: "BDT",
      value: 1401,
      transaction_id: "BG-1",
      items: [
        { item_id: "p1", item_name: "Rice", item_variant: "5 kg", price: 650.5, quantity: 2 },
        { item_id: "p2", price: 100, quantity: 1 },
      ],
    });
    expect(ga4Params("AddToCart", items, 1, "BDT", "BG-1")).not.toHaveProperty("transaction_id");
  });

  it("builds Meta params with unique content ids and the order id for a purchase", () => {
    expect(metaParams("PageView", items, 0, "BDT")).toEqual({});
    const params = metaParams("Purchase", [...items, items[0] as TrackItem], 1401, "BDT", "BG-1");
    expect(params).toMatchObject({ content_type: "product", content_ids: ["p1", "p2"], num_items: 5, order_id: "BG-1", currency: "BDT" });
    expect(metaParams("ViewContent", [items[0] as TrackItem], 650.5, "BDT")).toMatchObject({ content_name: "Rice" });
  });

  it("builds TikTok params and names Purchase as CompletePayment", () => {
    expect(TIKTOK_EVENT.Purchase).toBe("CompletePayment");
    expect(tiktokParams(items, 1401, "BDT").contents[1]).toEqual({ content_id: "p2", content_type: "product", quantity: 1, price: 100 });
  });
});

describe("browser identifiers", () => {
  it("reads a cookie by name", () => {
    expect(readCookie("a=1; _fbp=fb.1.2.3; b=x=y", "_fbp")).toBe("fb.1.2.3");
    expect(readCookie("b=x=y", "b")).toBe("x=y");
    expect(readCookie("a=1", "_fbp")).toBeUndefined();
  });

  it("takes the GA4 client id from the _ga cookie", () => {
    expect(gaClientIdFrom("GA1.1.123456789.1700000000")).toBe("123456789.1700000000");
    expect(gaClientIdFrom("garbage")).toBeUndefined();
    expect(gaClientIdFrom(undefined)).toBeUndefined();
  });

  it("builds _fbc from fbclid only when the cookie is missing", () => {
    expect(fbcFrom("fb.1.1.abc", "zzz", 5)).toBe("fb.1.1.abc");
    expect(fbcFrom(undefined, "zzz", 5)).toBe("fb.1.5.zzz");
    expect(fbcFrom(undefined, null, 5)).toBeUndefined();
  });

  it("classifies the traffic source", () => {
    const base = { search: "", referrer: "", hostname: "shop.test" };
    expect(classifySource(base)).toBe("direct");
    expect(classifySource({ ...base, referrer: "https://l.facebook.com/x" })).toBe("social");
    expect(classifySource({ ...base, referrer: "https://www.google.com/" })).toBe("search");
    expect(classifySource({ ...base, referrer: "https://blog.example/" })).toBe("referral");
    expect(classifySource({ ...base, referrer: "https://shop.test/a" })).toBe("direct");
    expect(classifySource({ ...base, search: "?utm_source=instagram" })).toBe("social");
    expect(classifySource({ ...base, search: "?utm_medium=cpc" })).toBe("search");
  });
});
