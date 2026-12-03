"use client";

import { createContext, useContext, type ReactNode } from "react";
import { EMPTY_NAV, type NavData } from "@/lib/storefront-api";

const NavContext = createContext<NavData>(EMPTY_NAV);

/** Fetched once per request in app/layout.tsx; every header, drawer and footer part reads it from here. */
export function NavProvider({ value, children }: { value: NavData; children: ReactNode }) {
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export const useNav = () => useContext(NavContext);
