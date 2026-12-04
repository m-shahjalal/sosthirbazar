import { getApiBaseUrl } from "@/lib/storefront-api";
import { type AdContext, readAdContext, readCookie } from "./ad-context";
import { consentCookie, consentGiven, readConsentCookie } from "./consent";
import { classifySource, getSessionId, getVisitorId, newEventId } from "./ids";
import { itemsValue } from "./items";
import { applyConsentToProviders, setAdvancedMatching, sendToProviders, type MatchingData } from "./providers";
import { firstPurchaseReport, isBotUserAgent, noTrackFlag } from "./suppress";
import type { ConsentChoice, TrackEventName, TrackItem, TrackingConfig } from "./types";

export type { ConsentChoice, TrackEventName, TrackItem, TrackingConfig } from "./types";

export interface TrackPayload {
  items?: TrackItem[];
  /** Defaults to the sum of the items. A purchase passes the server's order total. */
  value?: number;
  /** Fixed for a purchase: the order number, so the browser, Meta and TikTok count it once. */
  eventId?: string;
  /** A client-side navigation (page views only). */
  spa?: boolean;
  /** Search only: what the visitor typed. */
  searchString?: string;
}

/** What the visitor told us about themselves. Hashed by the pixel in the browser and by the API on the server. */
export type TrackUser = { phone?: string; email?: string; name?: string };

const CURRENCY = "BDT";
const FBP_WAIT_MS = 1500;

let config: TrackingConfig | null = null;
let choice: ConsentChoice | null = null;
/** The page view of the page on screen, so that agreeing to cookies sends that same view (same id) to the pixels that were waiting. */
let lastPageViewId: string | null = null;
/** Set once the visitor gave a phone or email, and sent with every later event. */
let knownUser: TrackUser | null = null;
const listeners = new Set<() => void>();
/** The visitor asked to change their choice (the footer link): the notice shows again. */
let promptOpen = false;

function notify(): void {
  for (const listener of listeners) listener();
}

/** Called by `<StorefrontTracker>` with the store's tracking setup. Idempotent: the same config on every render. */
export function configureTracking(next: TrackingConfig): void {
  if (typeof window === "undefined") return;
  config = next;
  choice = readConsentCookie(document.cookie);
}

export function getConsentChoice(): ConsentChoice | null {
  return choice;
}

export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isConsentPromptOpen(): boolean {
  return promptOpen;
}

export function openConsentPrompt(): void {
  promptOpen = true;
  notify();
}

function consentOn(): boolean {
  return config ? consentGiven(config, choice) : false;
}

/** Saves the visitor's choice, tells every provider, and sends the current page view to the ones that were waiting. */
export function setConsent(next: ConsentChoice): void {
  if (!config) return;
  const wasOn = consentOn();
  choice = next;
  // biome-ignore lint/suspicious/noDocumentCookie: a plain cookie, so the server can render the right consent defaults on the next request
  document.cookie = consentCookie(next);
  applyConsentToProviders(config, consentOn());
  promptOpen = false;
  notify();
  if (!wasOn && consentOn()) track("PageView", { spa: false, ...(lastPageViewId ? { eventId: lastPageViewId } : {}) });
}

/** The page, referrer, cookies and consent for the API. Read at send time, because the pixel writes `_fbp` after it loads. */
export function getAdContext(): AdContext {
  return readAdContext(consentOn());
}

/** The pixel sets `_fbp` a moment after it loads; the first events wait for it so Meta can match them to the browser. */
let waitedForPixelCookie = false;
async function waitForPixelCookie(): Promise<void> {
  if (waitedForPixelCookie || !config?.metaPixelId || !consentOn() || readCookie(document.cookie, "_fbp")) return;
  // Once per page load: a blocked pixel or a host that cannot hold cookies (localhost) must not slow every event.
  waitedForPixelCookie = true;
  const until = Date.now() + FBP_WAIT_MS;
  while (Date.now() < until && !readCookie(document.cookie, "_fbp")) await new Promise((resolve) => setTimeout(resolve, 100));
}

/** Staff browsing with `?notrack=1`, crawlers: nothing is reported at all. */
function suppressed(): boolean {
  if (isBotUserAgent(navigator.userAgent)) return true;
  try {
    return noTrackFlag(window.location.search, window.localStorage);
  } catch {
    return false;
  }
}

/**
 * The visitor gave a phone number or email (checkout, sign-in). The browser pixel gets it as advanced matching
 * (the pixel hashes it) and every later event carries it to the API, which hashes it for Conversions API.
 */
export function identifyVisitor(user: TrackUser): void {
  if (typeof window === "undefined" || !config || suppressed()) return;
  knownUser = { ...knownUser, ...user };
  if (!consentOn() || !config.metaPixelId) return;
  const matching: MatchingData = { externalId: getVisitorId() };
  const digits = knownUser.phone?.replace(/\D/g, "");
  if (digits) matching.phone = digits.startsWith("880") ? digits : digits.startsWith("0") ? `88${digits}` : digits;
  if (knownUser.email) matching.email = knownUser.email.trim().toLowerCase();
  const words = (knownUser.name ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words[0]) matching.firstName = words[0];
  if (words.length > 1) matching.lastName = words[words.length - 1] as string;
  setAdvancedMatching(config.metaPixelId, matching);
}

async function postEvent(event: TrackEventName, eventId: string, items: TrackItem[], value: number, orderId: string | undefined, searchString: string | undefined): Promise<void> {
  await waitForPixelCookie();
  const context = getAdContext();
  const body = {
    event,
    eventId,
    sessionId: getSessionId(),
    visitorId: getVisitorId(),
    source: classifySource({ search: window.location.search, referrer: document.referrer, hostname: window.location.hostname }),
    path: window.location.pathname.slice(0, 300) || "/",
    items,
    value,
    currency: CURRENCY,
    ...(orderId ? { orderId } : {}),
    ...(searchString ? { searchString } : {}),
    ...(knownUser ? { user: knownUser } : {}),
    context,
  };
  await fetch(`${getApiBaseUrl()}/storefront/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  });
}

/**
 * The one way the storefront reports what a visitor does. Every call has one event id, used by
 * - the first-party analytics (always, anonymous),
 * - the browser pixels (Meta, GA4, GTM, TikTok) when the visitor agreed and the event is on,
 * - the server (`POST /storefront/events`), which forwards to Meta and TikTok under the same id so each platform counts it once.
 */
export function track(event: TrackEventName, payload: TrackPayload = {}): void {
  if (typeof window === "undefined" || !config) return;
  try {
    if (suppressed()) return;
    // A purchase is reported once per order in this browser, however often the page is reloaded or the handler runs.
    if (event === "Purchase" && payload.eventId && !firstPurchaseReport(payload.eventId, window.sessionStorage)) return;
    const items = payload.items ?? [];
    const value = payload.value ?? itemsValue(items);
    const eventId = payload.eventId ?? newEventId();
    const orderId = event === "Purchase" ? eventId : undefined;
    if (event === "PageView") lastPageViewId = eventId;
    if (consentOn() && config.events[event]) {
      sendToProviders(config, { event, eventId, items, value, currency: CURRENCY, ...(orderId ? { orderId } : {}), spa: payload.spa ?? false, ...(payload.searchString ? { searchString: payload.searchString } : {}) });
    }
    void postEvent(event, eventId, items, value, orderId, payload.searchString).catch(() => {});
  } catch {
    // tracking must never break the shop
  }
}
