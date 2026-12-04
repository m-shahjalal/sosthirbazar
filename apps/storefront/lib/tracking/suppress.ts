/** Crawlers and link previewers: they never see a pixel event as a customer. Mirrors the API's `isBot`. */
const BOT_PATTERN = /bot|crawl|spider|slurp|facebookexternalhit|facebot|lighthouse|pingdom|preview|python-requests|curl\/|wget|node-fetch|axios|go-http-client/i;

const NO_TRACK_KEY = "bg_no_track";
const PURCHASE_KEY = "bg_purchases_sent";

export function isBotUserAgent(userAgent: string): boolean {
  return BOT_PATTERN.test(userAgent);
}

/**
 * Staff browse the live shop too. Opening any storefront URL with `?notrack=1` turns tracking off in that browser
 * (`?notrack=0` turns it back on), so admin previews and test orders never reach Meta or the shop statistics.
 */
export function noTrackFlag(search: string, storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null): boolean {
  try {
    const param = new URLSearchParams(search).get("notrack");
    if (param === "1") storage?.setItem(NO_TRACK_KEY, "1");
    else if (param === "0") storage?.removeItem(NO_TRACK_KEY);
    return storage?.getItem(NO_TRACK_KEY) === "1";
  } catch {
    return false;
  }
}

/** True the first time an order number is seen in this browser tab session, so a Purchase is never reported twice. */
export function firstPurchaseReport(orderId: string, storage: Pick<Storage, "getItem" | "setItem"> | null): boolean {
  try {
    const sent = new Set<string>(JSON.parse(storage?.getItem(PURCHASE_KEY) ?? "[]") as string[]);
    if (sent.has(orderId)) return false;
    sent.add(orderId);
    storage?.setItem(PURCHASE_KEY, JSON.stringify([...sent].slice(-20)));
    return true;
  } catch {
    return true;
  }
}
