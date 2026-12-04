"use client";

import { track, type TrackItem } from "@/lib/tracking";
import * as React from "react";
import { type CartLine, fetchStorefrontCatalog } from "./storefront-api";

export interface CartEntry {
  product: CartLine;
  quantity: number;
}

interface CartContextValue {
  items: CartEntry[];
  cartCount: number;
  cartSubtotal: number;
  /** False until the saved cart has been read: until then an empty cart only means "not loaded yet". */
  hydrated: boolean;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  /** Set when an older cart was converted and something could not be kept. */
  cartNotice: boolean;
  dismissCartNotice: () => void;
  getQuantity: (variantId: string) => number;
  addItem: (line: CartLine, qty?: number) => void;
  updateQuantity: (variantId: string, qty: number) => void;
  clearCart: () => void;
}

/** v2 keeps one line per variant. v1 kept one per product, without a variant (see migrateV1). */
const CART_STORAGE_KEY = "bagdad-storefront-cart-v2";
const LEGACY_STORAGE_KEY = "bagdad-storefront-cart-v1";

const CartContext = React.createContext<CartContextValue | null>(null);

/** One cart line as a tracking item: the product id, the name and the variant the customer picked. */
export function trackItemOf(line: CartLine, quantity: number): TrackItem {
  const variant = line.variantTitleEn || line.variantTitleBn;
  return { id: line.productId, name: line.name, ...(variant ? { variant } : {}), price: line.price, quantity };
}

const clamp = (qty: number, line: CartLine) => Math.max(0, Math.floor(line.maxQuantity === null ? qty : Math.min(qty, line.maxQuantity)));

/**
 * A cart saved before variants existed holds products, not variants. Each product that has no choices maps to its
 * default variant through the live catalog; anything else is dropped. Returns what was kept and whether anything was lost.
 */
async function migrateV1(raw: string): Promise<{ lines: Record<string, CartEntry>; lost: boolean }> {
  let old: Record<string, { product: { productId?: string }; quantity: number }>;
  try {
    old = JSON.parse(raw) as typeof old;
  } catch {
    return { lines: {}, lost: true };
  }
  const entries = Object.values(old);
  if (entries.length === 0) return { lines: {}, lost: false };
  const catalog = await fetchStorefrontCatalog();
  const lines: Record<string, CartEntry> = {};
  let lost = !catalog;
  for (const entry of entries) {
    const card = catalog?.products.find((candidate) => candidate.productId === entry.product?.productId);
    if (!card || card.hasVariants || !card.inStock || !card.defaultVariantId) {
      lost = true;
      continue;
    }
    lines[card.defaultVariantId] = {
      quantity: Math.max(1, Math.floor(entry.quantity)),
      product: {
        variantId: card.defaultVariantId,
        productId: card.productId,
        slug: card.slug,
        name: card.name,
        variantTitleBn: "",
        variantTitleEn: "",
        unitLabelBn: card.defaultUnitLabelBn,
        unitLabelEn: card.defaultUnitLabelEn,
        price: card.priceFrom,
        primaryImage: card.primaryImage,
        approximateWeight: false,
        maxQuantity: null,
      },
    };
  }
  return { lines, lost };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [itemsMap, setItemsMap] = React.useState<Record<string, CartEntry>>({});
  const [cartOpen, setCartOpen] = React.useState(false);
  const [cartNotice, setCartNotice] = React.useState(false);
  const [hydrated, setHydrated] = React.useState(false);
  // Writing waits until the saved cart has been read, or an empty cart would replace it.
  const loaded = React.useRef(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = window.localStorage.getItem(CART_STORAGE_KEY);
        if (saved) {
          setItemsMap(JSON.parse(saved) as Record<string, CartEntry>);
        } else {
          const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
          if (legacy) {
            const migrated = await migrateV1(legacy);
            if (!cancelled) {
              setItemsMap(migrated.lines);
              setCartNotice(migrated.lost);
            }
            window.localStorage.removeItem(LEGACY_STORAGE_KEY);
          }
        }
      } catch {
        // ignore storage read errors
      } finally {
        if (!cancelled) {
          loaded.current = true;
          setHydrated(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (!loaded.current) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(itemsMap));
    } catch {
      // ignore storage write errors
    }
  }, [itemsMap]);

  const addItem = React.useCallback((line: CartLine, qty = 1) => {
    track("AddToCart", { items: [trackItemOf(line, qty)] });
    setItemsMap((prev) => {
      const existing = prev[line.variantId];
      const quantity = clamp((existing?.quantity ?? 0) + qty, line);
      if (quantity <= 0) return prev;
      return { ...prev, [line.variantId]: { product: line, quantity } };
    });
  }, []);

  const updateQuantity = React.useCallback((variantId: string, qty: number) => {
    setItemsMap((prev) => {
      const next = { ...prev };
      const entry = next[variantId];
      if (qty <= 0) {
        delete next[variantId];
      } else if (entry) {
        next[variantId] = { ...entry, quantity: clamp(qty, entry.product) || entry.quantity };
      }
      return next;
    });
  }, []);

  const clearCart = React.useCallback(() => {
    setItemsMap({});
  }, []);

  const items = React.useMemo(() => Object.values(itemsMap), [itemsMap]);
  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const getQuantity = React.useCallback((variantId: string) => itemsMap[variantId]?.quantity ?? 0, [itemsMap]);

  return (
    <CartContext.Provider
      value={{
        items,
        cartCount,
        cartSubtotal,
        hydrated,
        cartOpen,
        setCartOpen,
        cartNotice,
        dismissCartNotice: () => setCartNotice(false),
        getQuantity,
        addItem,
        updateQuantity,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = React.useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}

/** The line a product card adds: the product's only variant. */
export function lineFromCard(card: import("./storefront-api").StorefrontProduct): CartLine {
  return {
    variantId: card.defaultVariantId,
    productId: card.productId,
    slug: card.slug,
    name: card.name,
    variantTitleBn: "",
    variantTitleEn: "",
    unitLabelBn: card.defaultUnitLabelBn,
    unitLabelEn: card.defaultUnitLabelEn,
    price: card.priceFrom,
    primaryImage: card.primaryImage,
    approximateWeight: false,
    maxQuantity: null,
  };
}
