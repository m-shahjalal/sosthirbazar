"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconArrowLeft,
  IconCheck,
  IconCopy,
  IconDeviceMobile,
  IconLock,
  IconPackage,
  IconShoppingBag,
  IconTruckDelivery,
} from "@tabler/icons-react";
import { accountApi } from "@/lib/account-api";
import { useAccount } from "@/lib/account-context";
import { useCart } from "@/lib/cart-context";
import { fill, pick, useStoreText } from "@/lib/text";
import { localDigits } from "@/lib/text-utils";
import { getAdContext, track } from "@/lib/tracking";
import { trackItemOf } from "@/lib/cart-context";
import {
  variantTitleOf,
  formatBdt,
  getApiBaseUrl,
  paymentFeeOf,
  resolveMediaUrl,
  validatePromoCode,
  type DeliveryZone,
  type PaymentMethodOption,
  type PromoValidation,
} from "@/lib/storefront-api";

interface CheckoutClientProps {
  deliveryZones: DeliveryZone[];
  paymentMethods: PaymentMethodOption[];
}

const bengaliDigits = "০১২৩৪৫৬৭৮৯";

/** The same shape the API accepts for a Bangladeshi mobile number (01712345678, +8801712345678, Bangla digits). */
function isMobileNumber(input: string): boolean {
  const ascii = input.replace(/[০-৯]/g, (digit) => String(bengaliDigits.indexOf(digit)));
  const digits = ascii.replace(/[\s\-().]/g, "").replace(/^\+/, "");
  return /^(01[3-9]\d{8}|8801[3-9]\d{8})$/.test(digits);
}

/** A TrxID as the API stores it: no spaces, upper case, 6 to 32 letters or digits. */
const cleanTransactionId = (input: string) => input.replace(/\s+/g, "").toUpperCase();
const isTransactionId = (input: string) => /^[A-Z0-9]{6,32}$/.test(cleanTransactionId(input));

const inputClass =
  "w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus-visible:border-emerald-600";
const errorInputClass =
  "w-full rounded-xl border border-danger-300 px-3.5 py-2.5 text-sm focus-visible:border-danger-600";

export function CheckoutClient({ deliveryZones, paymentMethods }: CheckoutClientProps) {
  const router = useRouter();
  const { items, cartSubtotal, clearCart } = useCart();
  const { customer } = useAccount();
  const { lang, s } = useStoreText();
  const c = s.checkout;
  const p = s.payment;

  const [customerName, setCustomerName] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [deliveryZoneId, setDeliveryZoneId] = React.useState(
    deliveryZones[0]?.id ?? ""
  );
  const [deliveryAddress, setDeliveryAddress] = React.useState("");
  // One key per checkout attempt: a double tap or a retry after a dropped connection returns the same order.
  const attemptKey = React.useRef<string>(crypto.randomUUID());
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [promoInput, setPromoInput] = React.useState("");
  const [promo, setPromo] = React.useState<PromoValidation | null>(null);
  const [promoMessage, setPromoMessage] = React.useState<string | null>(null);
  const [promoChecking, setPromoChecking] = React.useState(false);
  const [methodCode, setMethodCode] = React.useState(paymentMethods[0]?.code ?? "");
  const [senderNumber, setSenderNumber] = React.useState("");
  const [transactionId, setTransactionId] = React.useState("");
  const [senderError, setSenderError] = React.useState<string | null>(null);
  const [transactionError, setTransactionError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  // A signed in customer starts with their details filled in (guests are unchanged). Typing is never overwritten.
  const prefilled = React.useRef(false);
  const [signedInNote, setSignedInNote] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!customer || prefilled.current) return;
    prefilled.current = true;
    const local = customer.phone.replace(/^\+880/, "0");
    setCustomerName((value) => value || customer.name);
    setCustomerPhone((value) => value || local);
    setSignedInNote(local);
    accountApi
      .addresses()
      .then((rows) => {
        const best = rows.find((row) => row.isDefault) ?? rows[0];
        if (!best) return;
        setDeliveryAddress((value) => value || [best.addressLine1, best.addressLine2].filter(Boolean).join(", "));
        if (deliveryZones.some((zone) => zone.id === best.zoneId)) setDeliveryZoneId(best.zoneId);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer]);

  const selectedZone = deliveryZones.find((z) => z.id === deliveryZoneId);
  const discountAmount = promo?.valid ? promo.discountAmount : 0;
  const deliveryFee =
    !selectedZone || cartSubtotal === 0 || promo?.freeDelivery
      ? 0
      : cartSubtotal >= selectedZone.freeDeliveryThreshold
        ? 0
        : selectedZone.deliveryFee;
  const payableBeforeFee = cartSubtotal - discountAmount + deliveryFee;
  const method = paymentMethods.find((item) => item.code === methodCode);
  const manual = method?.kind === "manual";
  // The server computes the fee again; this is what the customer is shown and asked to send.
  const methodFee = method && manual ? paymentFeeOf(method, payableBeforeFee) : 0;
  const totalAmount = payableBeforeFee + methodFee;
  const methodName = (item: PaymentMethodOption) => pick(lang, item.nameBn, item.nameEn);

  const hasItems = items.length > 0;
  const initiatedCheckout = React.useRef(false);
  React.useEffect(() => {
    if (!hasItems || initiatedCheckout.current) return;
    initiatedCheckout.current = true;
    track("InitiateCheckout", { items: items.map((i) => trackItemOf(i.product, i.quantity)), value: cartSubtotal });
    // Once per checkout visit; later cart edits are not a new InitiateCheckout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasItems]);

  // The discount depends on the subtotal, so an applied code is checked again when the cart changes.
  React.useEffect(() => {
    if (!promo?.valid) return;
    let cancelled = false;
    validatePromoCode(promo.code, cartSubtotal).then((result) => {
      if (cancelled || !result) return;
      setPromo(result.valid ? result : null);
      setPromoMessage(result.valid ? null : result.message);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSubtotal]);

  const applyPromo = async () => {
    const code = promoInput.trim();
    if (!code) return;
    setPromoChecking(true);
    setPromoMessage(null);
    const result = await validatePromoCode(code, cartSubtotal);
    setPromoChecking(false);
    if (!result) {
      setPromoMessage(c.promoFailed);
      return;
    }
    setPromo(result.valid ? result : null);
    setPromoMessage(result.message);
  };

  const removePromo = () => {
    setPromo(null);
    setPromoMessage(null);
    setPromoInput("");
  };

  const chooseMethod = (code: string) => {
    setMethodCode(code);
    setSenderError(null);
    setTransactionError(null);
  };

  const copyNumber = async (number: string) => {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be refused; the number is on screen to type.
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0 || !method) return;

    setError(null);
    if (manual) {
      const badSender = !isMobileNumber(senderNumber);
      const badTransaction = !isTransactionId(transactionId);
      setSenderError(badSender ? p.senderInvalid : null);
      setTransactionError(badTransaction ? p.transactionInvalid : null);
      if (badSender || badTransaction) return;
    }
    setSubmitting(true);

    try {
      const res = await fetch(`${getApiBaseUrl()}/storefront/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": attemptKey.current },
        body: JSON.stringify({
          customerName,
          customerPhone,
          deliveryZoneId,
          deliveryAddress,
          payment: manual
            ? { method: method.code, senderNumber: senderNumber.trim(), transactionId: cleanTransactionId(transactionId) }
            : { method: method.code },
          discountCode: promo?.valid ? promo.code : undefined,
          notes: notes.trim() || undefined,
          items: items.map((i) => ({
            variantId: i.product.variantId,
            quantity: i.quantity,
          })),
          // The API is another origin and sees none of our cookies: the page, cookies and consent travel in the body.
          tracking: getAdContext(),
        }),
      });

      const data = (await res.json()) as {
        orderNumber?: string;
        totalAmount?: number;
        error?: string;
        code?: string;
      };

      if (!res.ok || !data.orderNumber) {
        // The server answered: a corrected attempt is a new attempt.
        attemptKey.current = crypto.randomUUID();
        if (res.status === 429) {
          const wait = Math.max(1, Math.ceil(Number(res.headers.get("Retry-After") ?? "60") / 60));
          throw new Error(fill(c.rateLimited, { minutes: wait }));
        }
        // Payment problems belong to the field they are about; everything else is shown at the top.
        if (data.code === "DUPLICATE_TRANSACTION") {
          setTransactionError(p.transactionDuplicate);
          setSubmitting(false);
          return;
        }
        if (data.code === "INVALID_TRANSACTION_ID") {
          setTransactionError(p.transactionInvalid);
          setSubmitting(false);
          return;
        }
        if (data.code === "INVALID_SENDER_NUMBER") {
          setSenderError(p.senderInvalid);
          setSubmitting(false);
          return;
        }
        if (data.code === "PAYMENT_METHOD_UNAVAILABLE") throw new Error(p.unavailable);
        throw new Error(data.error ?? c.failed);
      }

      // The server's total, not the one this page computed: it is what the customer owes and what Meta and TikTok get.
      track("Purchase", {
        items: items.map((i) => trackItemOf(i.product, i.quantity)),
        value: data.totalAmount ?? totalAmount,
        eventId: data.orderNumber,
      });
      clearCart();
      // The order page needs the phone number to show the order.
      router.push(
        `/orders/${encodeURIComponent(data.orderNumber)}?phone=${encodeURIComponent(customerPhone)}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : c.network);
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8faf9]">

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700"
            >
              <IconArrowLeft className="h-3.5 w-3.5" />
              <span>{c.back}</span>
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">{c.title}</h1>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <IconShoppingBag className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">{c.emptyTitle}</h2>
            <p className="mt-1 text-sm text-slate-500">{c.emptyText}</p>
            <Link
              href="/"
              className="mt-5 inline-flex rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              {c.browse}
            </Link>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Checkout Form */}
            <form
              onSubmit={handleSubmit}
              noValidate={manual}
              className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7"
            >
              <h2 className="text-lg font-bold text-slate-900">{c.formTitle}</h2>

              {signedInNote ? (
                <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
                  {fill(s.account.prefilled, { phone: localDigits(signedInNote, lang) })}
                </p>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700"
                >
                  {error}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="checkout-name" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {c.name} *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={c.namePlaceholder}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="checkout-phone" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {c.phone} *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    minLength={10}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="checkout-zone" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {c.zone} *
                  </label>
                  <select
                    id="checkout-zone"
                    required
                    value={deliveryZoneId}
                    onChange={(e) => setDeliveryZoneId(e.target.value)}
                    className={`${inputClass} bg-white`}
                  >
                    {deliveryZones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {fill(c.zoneOption, {
                          name: zone.name,
                          fee: formatBdt(zone.deliveryFee, lang),
                          minutes: zone.estimatedMinutes.toLocaleString(lang === "bn" ? "bn-BD" : "en-US"),
                        })}
                      </option>
                    ))}
                  </select>
                </div>

              </div>

              <div>
                <label htmlFor="checkout-address" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {c.address} *
                </label>
                <textarea
                  id="checkout-address"
                  required
                  minLength={5}
                  rows={3}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder={c.addressPlaceholder}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="checkout-notes" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {c.notes}
                </label>
                <input
                  id="checkout-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={c.notesPlaceholder}
                  className={inputClass}
                />
              </div>

              {/* Payment */}
              <div role="group" aria-labelledby="checkout-payment-title" className="space-y-3 border-t border-slate-100 pt-5">
                <h2 id="checkout-payment-title" className="text-lg font-bold text-slate-900">
                  {p.title}
                </h2>
                {paymentMethods.length === 0 ? (
                  <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                    {p.noMethods}
                  </div>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={p.title}>
                    {paymentMethods.map((item) => {
                      const selected = item.code === methodCode;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => chooseMethod(item.code)}
                          className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-start text-sm transition ${
                            selected
                              ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/15"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                              selected ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {item.kind === "cod" ? (
                              <IconTruckDelivery className="h-5 w-5" />
                            ) : (
                              <IconDeviceMobile className="h-5 w-5" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-900">{methodName(item)}</span>
                            <span className="block text-xs text-slate-500">
                              {item.kind === "cod"
                                ? p.codHint
                                : item.feeType === "none"
                                  ? p.accountTypes[item.accountType ?? "personal"]
                                  : `${p.accountTypes[item.accountType ?? "personal"]} · ${fill(p.feeBadge, { amount: formatBdt(paymentFeeOf(item, payableBeforeFee), lang) })}`}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {method && manual ? (
                  <div className="space-y-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                    <p className="text-sm text-slate-700">{fill(p.manualHint, { method: methodName(method) })}</p>
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs font-semibold text-slate-500">{p.sendTo}</dt>
                        <dd className="mt-0.5 flex items-center gap-2">
                          <span className="text-lg font-bold tracking-wide text-slate-900 tabular-nums" dir="ltr">
                            {method.merchantNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyNumber(method.merchantNumber ?? "")}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                          >
                            {copied ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
                            <span>{copied ? p.copied : p.copy}</span>
                          </button>
                        </dd>
                        <dd className="text-xs text-slate-500">{p.accountTypes[method.accountType ?? "personal"]}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold text-slate-500">{p.amountToSend}</dt>
                        <dd className="mt-0.5 text-lg font-bold text-emerald-700">{formatBdt(totalAmount, lang)}</dd>
                        {methodFee > 0 ? (
                          <dd className="text-xs text-slate-500">
                            {fill(p.fee, { method: methodName(method) })}: {formatBdt(methodFee, lang)}. {p.feeNote}
                          </dd>
                        ) : null}
                      </div>
                    </dl>
                    <p className="whitespace-pre-line rounded-xl bg-white/80 px-3 py-2 text-sm text-slate-700">
                      {pick(lang, method.instructionsBn ?? "", method.instructionsEn ?? "")}
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="checkout-sender" className="mb-1.5 block text-xs font-semibold text-slate-700">
                          {fill(p.senderNumber, { method: methodName(method) })} *
                        </label>
                        <input
                          id="checkout-sender"
                          type="tel"
                          inputMode="tel"
                          autoComplete="off"
                          value={senderNumber}
                          onChange={(e) => {
                            setSenderNumber(e.target.value);
                            setSenderError(null);
                          }}
                          aria-invalid={senderError ? true : undefined}
                          aria-describedby={senderError ? "checkout-sender-error" : undefined}
                          placeholder={p.senderPlaceholder}
                          className={senderError ? errorInputClass : inputClass}
                        />
                        {senderError ? (
                          <p id="checkout-sender-error" className="mt-1 text-xs font-medium text-danger-600">
                            {senderError}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <label htmlFor="checkout-trx" className="mb-1.5 block text-xs font-semibold text-slate-700">
                          {p.transactionId} *
                        </label>
                        <input
                          id="checkout-trx"
                          type="text"
                          autoComplete="off"
                          autoCapitalize="characters"
                          value={transactionId}
                          onChange={(e) => {
                            setTransactionId(e.target.value);
                            setTransactionError(null);
                          }}
                          aria-invalid={transactionError ? true : undefined}
                          aria-describedby={transactionError ? "checkout-trx-error" : "checkout-trx-help"}
                          placeholder={p.transactionPlaceholder}
                          className={`${transactionError ? errorInputClass : inputClass} uppercase placeholder:normal-case`}
                        />
                        {transactionError ? (
                          <p id="checkout-trx-error" className="mt-1 text-xs font-medium text-danger-600">
                            {transactionError}
                          </p>
                        ) : (
                          <p id="checkout-trx-help" className="mt-1 text-xs text-slate-500">
                            {p.transactionHelp}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={submitting || !method}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <IconLock className="h-4 w-4" />
                <span>
                  {submitting
                    ? c.processing
                    : fill(c.submit, { total: formatBdt(totalAmount, lang) })}
                </span>
              </button>
            </form>

            {/* Order Summary */}
            <aside className="h-fit rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
              <h2 className="text-lg font-bold text-slate-900">
                {fill(c.summary, { count: items.length.toLocaleString(lang === "bn" ? "bn-BD" : "en-US") })}
              </h2>

              <div className="mt-4 divide-y divide-slate-100">
                {items.map(({ product, quantity }) => {
                  const img = resolveMediaUrl(product.primaryImage);
                  return (
                    <div
                      key={product.variantId}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                          {img ? (
                            <img
                              src={img}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <IconPackage className="h-5 w-5" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {product.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {variantTitleOf(product, lang) ? `${variantTitleOf(product, lang)} · ` : ""}
                            {product.approximateWeight ? `${s.variant.approximateBadge} ` : ""}
                            {pick(lang, product.unitLabelBn, product.unitLabelEn)} ×{" "}
                            {quantity.toLocaleString(lang === "bn" ? "bn-BD" : "en-US")}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-slate-900">
                        {formatBdt(product.price * quantity, lang)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 border-t border-slate-200 pt-4">
                <label htmlFor="checkout-promo" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {c.promo}
                </label>
                {promo?.valid ? (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm">
                    <span className="font-semibold text-emerald-800">
                      {promo.code}
                      {promo.name ? ` • ${promo.name}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={removePromo}
                      className="text-xs font-semibold text-slate-500 hover:text-danger-600"
                    >
                      {c.remove}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      id="checkout-promo"
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void applyPromo();
                        }
                      }}
                      placeholder={c.promoPlaceholder}
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm uppercase placeholder:normal-case focus-visible:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => void applyPromo()}
                      disabled={promoChecking || !promoInput.trim()}
                      className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {promoChecking ? c.checking : c.apply}
                    </button>
                  </div>
                )}
                {promoMessage ? (
                  <p
                    className={`mt-1.5 text-xs ${promo?.valid ? "text-emerald-700" : "text-danger-600"}`}
                  >
                    {promoMessage}
                  </p>
                ) : null}
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>{c.subtotal}</span>
                  <span className="font-medium text-slate-900">
                    {formatBdt(cartSubtotal, lang)}
                  </span>
                </div>
                {discountAmount > 0 ? (
                  <div className="flex justify-between text-slate-600">
                    <span>{c.promoDiscount}</span>
                    <span className="font-medium text-emerald-700">
                      -{formatBdt(discountAmount, lang)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between text-slate-600">
                  <span>{c.delivery}</span>
                  <span className="font-medium text-emerald-700">
                    {deliveryFee === 0 ? c.free : formatBdt(deliveryFee, lang)}
                  </span>
                </div>
                {methodFee > 0 && method ? (
                  <div className="flex justify-between text-slate-600">
                    <span>{fill(p.fee, { method: methodName(method) })}</span>
                    <span className="font-medium text-slate-900">{formatBdt(methodFee, lang)}</span>
                  </div>
                ) : null}
                {selectedZone && deliveryFee > 0 ? (
                  <p className="text-[11px] text-slate-400">
                    {fill(c.freeAbove, { amount: formatBdt(selectedZone.freeDeliveryThreshold, lang) })}
                  </p>
                ) : null}
                <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                  <span>{c.total}</span>
                  <span>{formatBdt(totalAmount, lang)}</span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
