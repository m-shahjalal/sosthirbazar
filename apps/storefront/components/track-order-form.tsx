"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "@/lib/account-context";
import { normalizeDigits } from "@/lib/list-params";
import { lookupOrder } from "@/lib/storefront-api";
import { useStoreText } from "@/lib/text";

const ORDER_NUMBER = /^BG-\d{6}-[A-Z0-9]{6}$/;
/** 01XXXXXXXXX, optionally written with +880 or 880. */
const PHONE = /^(?:\+?880|0)1[3-9]\d{8}$/;

/** Guest order tracking: one generic answer for every failure but a rate limit, so it cannot be used to probe orders. */
export function TrackOrderForm() {
  const { s } = useStoreText();
  const router = useRouter();
  const { customer } = useAccount();
  const [number, setNumber] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [errors, setErrors] = React.useState<{ number?: string; phone?: string }>({});
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (customer) router.replace("/account");
  }, [customer, router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const orderNumber = normalizeDigits(number.trim()).toUpperCase().replace(/\s+/g, "");
    const digits = normalizeDigits(phone.trim()).replace(/[\s-]/g, "");
    const next = {
      number: ORDER_NUMBER.test(orderNumber) ? undefined : s.track.invalidNumber,
      phone: PHONE.test(digits) ? undefined : s.track.invalidPhone,
    };
    setErrors(next);
    setMessage("");
    if (next.number || next.phone) return;
    setBusy(true);
    const result = await lookupOrder(orderNumber, digits);
    if (result.kind === "found") {
      router.push(`/orders/${encodeURIComponent(result.orderNumber)}?phone=${encodeURIComponent(digits)}`);
      return;
    }
    setBusy(false);
    setMessage(result.kind === "rate-limited" ? s.track.rateLimited : result.kind === "network" ? s.track.networkError : s.track.notFound);
  }

  if (customer) return <p role="status" className="text-sm text-slate-700">{s.track.signedInHint}</p>;

  const input = (invalid: boolean) =>
    `mt-1.5 h-12 w-full rounded-xl border bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-500 ${invalid ? "border-danger-600" : "border-slate-300"} focus:border-emerald-600`;
  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-busy={busy}>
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
          placeholder="BG-261203-AB12CD"
          className={input(Boolean(errors.number))}
        />
        {errors.number ? (
          <p id="track-number-error" className="mt-1.5 text-sm font-medium text-danger-700">{errors.number}</p>
        ) : (
          <p id="track-number-hint" className="mt-1.5 text-sm text-slate-600">{s.track.orderNumberHint}</p>
        )}
      </div>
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
