"use client";

import { type Locale, messages } from "@bagdad/i18n";
import * as React from "react";
import { resolveLang } from "./locale";

export { fill, pick } from "./text-utils";

/** The shop language is the admin's `locale` cookie (the same browser setting), Bangla when there is none. */
function readLang(): Locale {
  if (typeof document === "undefined") return "bn";
  const match = document.cookie.match(/(?:^|; )locale=([^;]*)/);
  return resolveLang(match?.[1]);
}

const listeners = new Set<() => void>();

/** Switches the shop language: writes the shared `locale` cookie for a year and re-renders every reader of it. */
export function setLang(lang: Locale) {
  // biome-ignore lint/suspicious/noDocumentCookie: the shop language cookie is read by the server on every request, so it must be a plain cookie
  document.cookie = `locale=${lang}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = lang;
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // A cookie has no change event: pick up a switch made in another tab when the person comes back.
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    listeners.delete(onChange);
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

