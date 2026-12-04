"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "@/lib/account-context";
import { normalizeDigits } from "@/lib/list-params";
import { lookupOrderDetail, type OrderLookup } from "@/lib/order-lookup";
import { saveOrderAccess } from "@/lib/order-access";
import { normalizeBdMobile } from "@/lib/phone";
import type { OrderDetailResponse } from "@/lib/storefront-api";
import { useStoreText } from "@/lib/text";

/** New orders are SB-, orders before the rename keep their BG- number. */
const ORDER_NUMBER = /^(?:SB|BG)-\d{6}-[A-Z0-9]{6}$/;

interface TrackOrderFormProps {
  /** The order is already known (a shared link): only the phone is asked, and the order is handed to `onFound`. */
  orderNumber?: string;
  onFound?: (order: OrderDetailResponse) => void;
}

/** Guest order tracking: one generic answer for every failure but a rate limit, so it cannot be used to probe orders. */
export function TrackOrderForm({ orderNumber: knownNumber, onFound }: TrackOrderFormProps = {}) {
  const { s } = useStoreText();
  const router = useRouter();
  const { customer } = useAccount();
  const [number, setNumber] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [errors, setErrors] = React.useState<{ number?: string; phone?: string }>({});
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (customer && !knownNumber) router.replace("/account");
  }, [customer, knownNumber, router]);

  function focusFirstInvalid(problems: { number?: string; phone?: string }) {
    const id = problems.number ? "track-number" : problems.phone ? "track-phone" : null;
    const element = id ? document.getElementById(id) : null;
    element?.scrollIntoView({ block: "center", behavior: "smooth" });
    element?.focus({ preventScroll: true });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const orderNumber = knownNumber ?? normalizeDigits(number.trim()).toUpperCase().replace(/\s+/g, "");
    const digits = normalizeBdMobile(phone);
    const next = {
      number: ORDER_NUMBER.test(orderNumber) ? undefined : s.track.invalidNumber,
      phone: digits ? undefined : phone.trim() ? s.track.invalidPhone : s.track.phoneRequired,
    };
    setErrors(next);
    setMessage("");
    if (next.number || next.phone || !digits) {
      focusFirstInvalid(next);
      return;
    }
    setBusy(true);
    const result: OrderLookup = await lookupOrderDetail(orderNumber, digits);
    if (result.kind === "found") {
      saveOrderAccess(result.order.orderNumber, { phone: digits });
      if (onFound) {
        onFound(result.order);
        return;
      }
      router.push(`/orders/${encodeURIComponent(result.order.orderNumber)}`);
      return;
    }
    setBusy(false);
    setMessage(result.kind === "rate-limited" ? s.track.rateLimited : result.kind === "network" ? s.track.networkError : s.track.notFound);
  }

  if (customer && !knownNumber) return <p role="status" className="text-sm text-slate-700">{s.track.signedInHint}</p>;

  const input = (invalid: boolean) =>
    `mt-1.5 h-12 w-full rounded-xl border bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-500 ${invalid ? "border-danger-600" : "border-slate-300"} focus:border-emerald-600`;
  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-busy={busy}>
      {knownNumber ? null : (
      <div>
        <label htmlFor="track-number" className="text-sm font-semibold text-slate-900">{s.track.orderNumber}</label>
        <input
          id="track-number"
          value={number}
          onChange={(event) => setNumber(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={Boolean(errors.number)}
          aria-describedby={errors.number ? "track-number-error" : "track-number-hint"}
          placeholder="SB-261203-AB12CD"
          className={input(Boolean(errors.number))}
        />
        {errors.number ? (
          <p id="track-number-error" className="mt-1.5 text-sm font-medium text-danger-700">{errors.number}</p>
        ) : (
          <p id="track-number-hint" className="mt-1.5 text-sm text-slate-600">{s.track.orderNumberHint}</p>
        )}
      </div>
      )}
      <div>
        <label htmlFor="track-phone" className="text-sm font-semibold text-slate-900">{s.track.phone}</label>
        <input
          id="track-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={errors.phone ? "track-phone-error" : "track-phone-hint"}
          placeholder={s.checkout.phonePlaceholder}
          className={input(Boolean(errors.phone))}
        />
        {errors.phone ? (
          <p id="track-phone-error" className="mt-1.5 text-sm font-medium text-danger-700">{errors.phone}</p>
        ) : (
          <p id="track-phone-hint" className="mt-1.5 text-sm text-slate-600">{s.track.phoneHint}</p>
        )}
      </div>
      <div role="alert" className="min-h-0">
        {message ? <p className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">{message}</p> : null}
      </div>
      <button
        type="submit"
        disabled={busy}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-6 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-70 sm:w-auto"
      >
        {busy ? s.track.searching : s.track.submit}
      </button>
    </form>
  );
}
