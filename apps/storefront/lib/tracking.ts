/**
 * Browser-side tracking events. The layout injects the Meta Pixel and gtag only when they are
 * enabled and writes the per-event switches to `window.__bgTrack`; with no switch on, nothing fires.
 */
export type TrackEvent = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";

export interface TrackPayload {
  ids: string[];
  value: number;
  currency?: string;
  /** Same id for the same logical event, so retries are not counted twice. */
  eventId?: string;
}

type TrackWindow = Window & {
  __bgTrack?: Partial<Record<TrackEvent, boolean>>;
  fbq?: (...args: unknown[]) => void;
  gtag?: (...args: unknown[]) => void;
};

const GA_EVENT: Record<TrackEvent, string> = {
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Purchase: "purchase",
};

const fired = new Set<string>();

export function trackEvent(event: TrackEvent, payload: TrackPayload): void {
  if (typeof window === "undefined") return;
  const w = window as TrackWindow;
  if (!w.__bgTrack?.[event]) return;
  // Guards double firing (React strict mode effects, repeated renders) for identical events.
  if (payload.eventId) {
    const key = `${event}:${payload.eventId}`;
    if (fired.has(key)) return;
    fired.add(key);
  }
  const currency = payload.currency ?? "BDT";
  try {
    w.fbq?.(
      "track",
      event,
      { content_ids: payload.ids, content_type: "product", value: payload.value, currency },
      payload.eventId ? { eventID: payload.eventId } : undefined
    );
    w.gtag?.("event", GA_EVENT[event], {
      currency,
      value: payload.value,
      ...(event === "Purchase" && payload.eventId ? { transaction_id: payload.eventId } : {}),
      items: payload.ids.map((id) => ({ item_id: id })),
    });
  } catch {
    // tracking must never break the shop
  }
}
