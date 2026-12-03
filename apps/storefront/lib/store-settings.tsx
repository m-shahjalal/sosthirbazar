"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/storefront-api";

const StoreSettingsContext = createContext<StoreSettings>(DEFAULT_SETTINGS);

/** Fetched once per request in app/layout.tsx and handed to every client component below it. */
export function StoreSettingsProvider({
  value,
  children,
}: {
  value: StoreSettings;
  children: ReactNode;
}) {
  return <StoreSettingsContext.Provider value={value}>{children}</StoreSettingsContext.Provider>;
}

export function useStoreSettings(): StoreSettings {
  return useContext(StoreSettingsContext);
}
