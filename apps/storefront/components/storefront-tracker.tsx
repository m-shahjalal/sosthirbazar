"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { configureTracking, track, type TrackingConfig } from "@/lib/tracking";

/**
 * Hands the store's tracking setup to `lib/tracking` and reports a `PageView` on every navigation, the first
 * load included. Everything else (view, cart, checkout, purchase) is reported where it happens with `track()`.
 */
export function StorefrontTracker({ config }: { config: TrackingConfig }) {
  // The same value on every render, and it must be set before the first effect of any child runs.
  configureTracking(config);
  const pathname = usePathname();
  const lastTracked = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || lastTracked.current === pathname) return;
    const spa = lastTracked.current !== null;
    lastTracked.current = pathname;
    track("PageView", { spa });
  }, [pathname]);

  return null;
}
