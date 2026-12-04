"use client";

import * as React from "react";
import { lookupOrderDetail } from "@/lib/order-lookup";
import { type OrderAccess, readOrderAccess } from "@/lib/order-access";
import type { OrderDetailResponse } from "@/lib/storefront-api";
import { useStoreText } from "@/lib/text";
import { OrderView } from "./order-view";
import { TrackOrderForm } from "./track-order-form";

type State =
  | { kind: "loading" }
  | { kind: "order"; order: OrderDetailResponse; access: OrderAccess | null }
  | { kind: "ask-phone" };

/**
 * The page behind /orders/{number}. The phone that unlocks the order comes from this tab (saved at checkout or tracking),
 * never from the URL. Without it, for example on a shared link, the visitor is asked for the phone.
 */
export function OrderLookupClient({ orderNumber }: { orderNumber: string }) {
  const { lang, s } = useStoreText();
  const [state, setState] = React.useState<State>({ kind: "loading" });

  React.useEffect(() => {
    let live = true;
    const access = readOrderAccess(orderNumber);
    if (!access) {
      setState({ kind: "ask-phone" });
      return;
    }
    lookupOrderDetail(orderNumber, access.phone).then((result) => {
      if (!live) return;
      setState(result.kind === "found" ? { kind: "order", order: result.order, access } : { kind: "ask-phone" });
    });
    return () => {
      live = false;
    };
  }, [orderNumber]);

  if (state.kind === "order") return <OrderView order={state.order} lang={lang} confirmation={state.order.orderStatus === "pending" ? { etaMinutes: state.access?.etaMinutes } : undefined} />;
  if (state.kind === "ask-phone") {
    return (
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
        <h1 className="text-xl font-bold text-slate-900">{s.orderPage.askPhoneTitle}</h1>
        <p className="mb-5 mt-2 text-sm text-slate-600">{s.orderPage.askPhoneText}</p>
        <TrackOrderForm orderNumber={orderNumber} onFound={(order) => setState({ kind: "order", order, access: readOrderAccess(order.orderNumber) })} />
      </div>
    );
  }
  return (
    <p role="status" className="py-20 text-center text-sm text-slate-500">
      {s.orderPage.loading}
    </p>
  );
}
