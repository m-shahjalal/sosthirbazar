"use client";

import { IconHeart, IconHeartFilled } from "@tabler/icons-react";
import { useWishlist } from "@/lib/saved-store";
import { fill, useStoreText } from "@/lib/text";

/** Heart toggle for the wishlist. `overlay` is the round button on a product card image. */
export function WishlistButton({ slug, name, overlay = false }: { slug: string; name: string; overlay?: boolean }) {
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
