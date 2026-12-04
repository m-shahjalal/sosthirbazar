"use client";

import { IconHeart, IconHeartFilled } from "@tabler/icons-react";
import { useWishlist } from "@/lib/saved-store";
import { track } from "@/lib/tracking";
import { fill, useStoreText } from "@/lib/text";

/** Heart toggle for the wishlist. `overlay` is the round button on a product card image. */
export function WishlistButton({ slug, name, productId, price, overlay = false }: { slug: string; name: string; productId: string; price: number; overlay?: boolean }) {
  const { s } = useStoreText();
  const { has, toggle } = useWishlist();
  const saved = has(slug);
  const Icon = saved ? IconHeartFilled : IconHeart;
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={fill(saved ? s.saved.remove : s.saved.add, { name })}
      onClick={(event) => {
        // Inside a card link: toggling must not open the product.
        event.preventDefault();
        event.stopPropagation();
        if (!saved) track("AddToWishlist", { items: [{ id: productId, name, price, quantity: 1 }] });
        toggle(slug);
      }}
      className={
        overlay
          ? "absolute end-2.5 top-2.5 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-500 shadow-xs hover:text-danger-600"
          : "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-danger-600"
      }
    >
      <Icon className={`h-5 w-5 ${saved ? "text-danger-600" : ""}`} aria-hidden="true" />
    </button>
  );
}
