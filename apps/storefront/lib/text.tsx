"use client";

import { type Locale, messages } from "@sosthirbazar/i18n";
import * as React from "react";

export { fill, pick } from "./text-utils";

/** The shop language is the admin's `locale` cookie (the same browser setting), Bangla when there is none. */
function readLang(): Locale {
  if (typeof document === "undefined") return "bn";
  const match = document.cookie.match(/(?:^|; )locale=([^;]*)/);
  return match?.[1] === "en" ? "en" : "bn";
}

function subscribe(onChange: () => void) {
  // A cookie has no change event: pick up a switch made in another tab when the person comes back.
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export function useLang(): Locale {
  return React.useSyncExternalStore(subscribe, readLang, () => "bn");
}


/** The texts of the shop's variant features in the shop language, and the language itself. */
export function useStoreText() {
  const lang = useLang();
  return { lang, s: messages[lang].storefront };
}

