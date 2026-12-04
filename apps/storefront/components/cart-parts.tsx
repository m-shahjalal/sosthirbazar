"use client";

import Link from "next/link";
import { IconShoppingBag, IconTruckDelivery } from "@tabler/icons-react";
import type { cartEstimate } from "@/lib/cart-totals";
import { formatBdt } from "@/lib/storefront-api";
import { fill, useStoreText } from "@/lib/text";

/** Shown until the saved cart has been read, so a full cart never flashes as empty. */
export function CartSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="animate-pulse space-y-4">
      <div className="h-8 w-48 rounded-lg bg-slate-200" />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-3 py-2">
              <div className="h-16 w-16 rounded-xl bg-slate-100" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-slate-200" />
                <div className="h-3 w-1/3 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
        <div className="h-56 rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

/** The one empty cart: the same words and icon on /cart and /checkout. */
export function EmptyCart({ heading: Heading = "h2" }: { heading?: "h1" | "h2" }) {
  const { s } = useStoreText();
  return (
    <div className="mx-auto max-w-md py-14 text-center">
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
        <IconShoppingBag className="h-7 w-7" aria-hidden="true" />
      </div>
      <Heading className="text-h1 font-bold text-slate-900">{s.shell.cartEmpty}</Heading>
      <p className="mt-1 text-sm text-slate-600">{s.shell.cartEmptyHint}</p>
      <Link href="/products" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700">
        {s.shell.cartBrowse}
      </Link>
    </div>
  );
}

/** "আর ৳X কিনলে ডেলিভারি ফ্রি" with a bar. Nothing is shown when the threshold is not known. */
export function FreeDeliveryProgress({ remaining, percent }: { remaining: number | null; percent: number }) {
  const { lang, s } = useStoreText();
  if (remaining === null) return null;
  return (
    <div className="rounded-xl bg-emerald-50 p-3">
      <div className="flex items-center gap-2 text-sm font-medium text-emerald-900">
        <IconTruckDelivery className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
        {remaining > 0 ? <span>{fill(s.cart.freeMore, { amount: formatBdt(remaining, lang) })}</span> : <span className="font-semibold">{s.cart.freeReached}</span>}
      </div>
      <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-emerald-200">
        <div className="h-full rounded-full bg-emerald-600 transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** The delivery line of an estimate: the exact fee, "from" the cheapest fee, or a note that checkout will tell. */
export function DeliveryValue({ estimate }: { estimate: ReturnType<typeof cartEstimate> }) {
  const { lang, s } = useStoreText();
  if (estimate.deliveryFee === null) return <>{s.cart.deliveryUnknown}</>;
  if (estimate.deliveryFee === 0) return <>{s.shell.free}</>;
  const amount = formatBdt(estimate.deliveryFee, lang);
  return <>{estimate.exact ? amount : fill(s.cart.deliveryFrom, { amount })}</>;
}
