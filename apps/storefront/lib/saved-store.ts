"use client";

import * as React from "react";
import { parseSaved, pushRecent, RECENT_MAX, toggleSaved, WISHLIST_MAX } from "./saved-list";

/** Wishlist and recently viewed live in localStorage as slug lists; this wraps them as external stores. */
function createStore(key: string, max: number) {
  const listeners = new Set<() => void>();
  let raw: string | null = null;
  let snapshot: string[] = [];
  const EMPTY: string[] = [];

  const read = () => {
    let next: string | null = null;
    try {
      next = window.localStorage.getItem(key);
    } catch {
      next = null;
    }
    if (next !== raw) {
      raw = next;
      snapshot = parseSaved(next, max);
    }
    return snapshot;
  };
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const write = (list: string[]) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // storage full or blocked: the list simply is not kept
    }
    emit();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };
  return {
    use: () => React.useSyncExternalStore(subscribe, read, () => EMPTY),
    update: (change: (list: string[]) => string[]) => write(change(read())),
  };
}

const wishlist = createStore("bagdad-storefront-wishlist-v1", WISHLIST_MAX);
const recent = createStore("bagdad-storefront-recent-v1", RECENT_MAX);

export const useWishlist = () => {
  const slugs = wishlist.use();
  return { slugs, has: (slug: string) => slugs.includes(slug), toggle: (slug: string) => wishlist.update((list) => toggleSaved(list, slug, WISHLIST_MAX)) };
};

export const useRecentSlugs = () => recent.use();
export const recordViewed = (slug: string) => recent.update((list) => (list[0] === slug ? list : pushRecent(list, slug, RECENT_MAX)));
