"use client";

import * as React from "react";
import { type DeliveryQuote, quoteFromZones } from "./cart-totals";
import { loadDraft } from "./checkout-draft";
import { type DeliveryZone, fetchStorefrontCatalog } from "./storefront-api";

let cached: Promise<DeliveryZone[]> | null = null;

/** The delivery zones once per page load, for screens that were not given them by the server. */
function loadZones(): Promise<DeliveryZone[]> {
  cached ??= fetchStorefrontCatalog().then((catalog) => {
    if (!catalog) cached = null;
    return catalog?.deliveryZones ?? [];
  });
  return cached;
}

/**
 * The delivery quote the cart shows: the exact fee once the customer has chosen a zone at checkout (kept in the tab's
 * checkout draft), otherwise the cheapest fee as "from". `enabled` delays the fetch for a closed drawer.
 */
export function useDeliveryQuote(initialZones?: DeliveryZone[], enabled = true): DeliveryQuote | null {
  const [zones, setZones] = React.useState<DeliveryZone[]>(initialZones ?? []);
  const [zoneId, setZoneId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!enabled) return;
    setZoneId(loadDraft()?.zoneId || null);
    if (initialZones) return;
    let live = true;
    loadZones().then((loaded) => live && setZones(loaded));
    return () => {
      live = false;
    };
  }, [enabled, initialZones]);

  return React.useMemo(() => quoteFromZones(zones, zoneId), [zones, zoneId]);
}
