"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconArrowLeft,
  IconCash,
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconDeviceMobile,
  IconLock,
  IconPackage,
  IconBrandWhatsapp,
  IconPhone,
  IconTruckDelivery,
} from "@tabler/icons-react";
import { accountApi } from "@/lib/account-api";
import { useAccount } from "@/lib/account-context";
import { cartEstimate, quoteFromZones } from "@/lib/cart-totals";
import { trackItemOf, useCart } from "@/lib/cart-context";
import {
  type CheckoutField,
  type CheckoutValues,
  FIELD_IDS,
  cleanTransactionId,
  combineAddress,
  fieldProblem,
  firstInvalidField,
  promoMessageOf,
  serverProblem,
  validateCheckout,
  type FieldProblem,
} from "@/lib/checkout-form";
import { clearDraft, loadDraft, saveDraft } from "@/lib/checkout-draft";
import { saveOrderAccess } from "@/lib/order-access";
import { normalizeBdMobile } from "@/lib/phone";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, pick, useStoreText } from "@/lib/text";
import { localDigits, telHref, whatsappHref } from "@/lib/text-utils";
import { getAdContext, identifyVisitor, track } from "@/lib/tracking";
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
import { CartSkeleton, EmptyCart, FreeDeliveryProgress } from "./cart-parts";

interface CheckoutClientProps {
  deliveryZones: DeliveryZone[];
  paymentMethods: PaymentMethodOption[];
}

const inputBase =
  "w-full rounded-xl border bg-white px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-500 sm:py-2.5 sm:text-sm";
const inputClass = (invalid: boolean) =>
  `${inputBase} ${invalid ? "border-danger-600 focus-visible:border-danger-600" : "border-slate-300 focus-visible:border-emerald-600"}`;
const labelClass = "mb-1.5 block text-sm font-semibold text-slate-800";
const hintClass = "mt-1.5 text-xs text-slate-600";
const errorClass = "mt-1.5 text-sm font-medium text-danger-700";

/** Brings an element to the middle of the screen without a jump for people who asked for less motion. */
function bringIntoView(element: HTMLElement | null, focus = false) {
  if (!element) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({
    block: "center",
    behavior: calm ? "auto" : "smooth",
  });
  if (focus) element.focus({ preventScroll: true });
}

export function CheckoutClient({
  deliveryZones,
  paymentMethods,
}: CheckoutClientProps) {
  const router = useRouter();
  const { hydrated, items, cartSubtotal, clearCart } = useCart();
  const { customer } = useAccount();
  const { hotline, home } = useStoreSettings();
  const whatsapp = whatsappHref(home.info.whatsapp);
  const { lang, s } = useStoreText();
  const c = s.checkout;
  const p = s.payment;
  const num = (value: number) =>
    value.toLocaleString(lang === "bn" ? "bn-BD" : "en-US");

  // Cash on delivery first, then the manual methods in the order the shop set them.
  const methods = React.useMemo(
    () =>
      [...paymentMethods].sort(
        (a, b) => Number(b.kind === "cod") - Number(a.kind === "cod"),
      ),
    [paymentMethods],
  );

  const [customerName, setCustomerName] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  // No zone is assumed: it is chosen, or comes from the saved address or the saved draft.
  const [deliveryZoneId, setDeliveryZoneId] = React.useState("");
  const [deliveryAddress, setDeliveryAddress] = React.useState("");
  const [landmark, setLandmark] = React.useState("");
  // One key per checkout attempt: a double tap or a retry after a dropped connection returns the same order.
  const attemptKey = React.useRef<string>(crypto.randomUUID());
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [placed, setPlaced] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const errorRef = React.useRef<HTMLDivElement>(null);
  const [promoInput, setPromoInput] = React.useState("");
  const [promo, setPromo] = React.useState<PromoValidation | null>(null);
  const [promoMessage, setPromoMessage] = React.useState<Pick<PromoValidation, "reason" | "minOrderAmount" | "message"> | null>(null);
  const [promoChecking, setPromoChecking] = React.useState(false);
  const [promoOpen, setPromoOpen] = React.useState(false);
  const [summaryOpen, setSummaryOpen] = React.useState(false);
  const [methodCode, setMethodCode] = React.useState(methods[0]?.code ?? "");
  const [senderNumber, setSenderNumber] = React.useState("");
  const [transactionId, setTransactionId] = React.useState("");
  const [errors, setErrors] = React.useState<
    Partial<Record<CheckoutField, string>>
  >({});
  const [copied, setCopied] = React.useState(false);

  const values: CheckoutValues = {
    name: customerName,
    phone: customerPhone,
    zoneId: deliveryZoneId,
    address: deliveryAddress,
    senderNumber,
    transactionId,
  };

  const problemText = (problem: FieldProblem): string => {
    switch (problem) {
      case "name":
        return c.errors.name;
      case "phoneRequired":
        return c.errors.phoneRequired;
      case "phoneInvalid":
        return c.errors.phoneInvalid;
      case "zone":
        return c.errors.zone;
      case "address":
        return c.errors.address;
      case "sender":
        return p.senderInvalid;
      case "transaction":
        return p.transactionInvalid;
    }
  };
  const setFieldError = (field: CheckoutField, message: string | null) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  const checkField = (field: CheckoutField) => {
    const problem = fieldProblem(field, values);
    setFieldError(field, problem ? problemText(problem) : null);
  };
  const clearFieldError = (field: CheckoutField) => {
    if (errors[field]) setFieldError(field, null);
  };
  const focusField = (field: CheckoutField) =>
    bringIntoView(document.getElementById(FIELD_IDS[field]), true);

  // The draft: what was typed survives a trip to the payment app and back (same tab, gone when it closes).
  const [draftReady, setDraftReady] = React.useState(false);
  React.useEffect(() => {
    const draft = loadDraft();
    if (draft) {
      if (draft.name) setCustomerName(draft.name);
      if (draft.phone) setCustomerPhone(draft.phone);
      if (
        draft.zoneId &&
        deliveryZones.some((zone) => zone.id === draft.zoneId)
      )
        setDeliveryZoneId(draft.zoneId);
      if (draft.address) setDeliveryAddress(draft.address);
      if (draft.landmark) setLandmark(draft.landmark);
      if (draft.notes) setNotes(draft.notes);
      if (
        draft.methodCode &&
        methods.some((item) => item.code === draft.methodCode)
      )
        setMethodCode(draft.methodCode);
      if (draft.senderNumber) setSenderNumber(draft.senderNumber);
      if (draft.transactionId) setTransactionId(draft.transactionId);
    }
    setDraftReady(true);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => {
    if (!draftReady || placed) return;
    saveDraft({
      name: customerName,
      phone: customerPhone,
      zoneId: deliveryZoneId,
      address: deliveryAddress,
      landmark,
      notes,
      methodCode,
      senderNumber,
      transactionId,
    });
  }, [
    draftReady,
    placed,
    customerName,
    customerPhone,
    deliveryZoneId,
    deliveryAddress,
    landmark,
    notes,
    methodCode,
    senderNumber,
    transactionId,
  ]);

  // A signed in customer starts with their details filled in (guests are unchanged). Typing is never overwritten.
  const prefilled = React.useRef(false);
  const [signedInNote, setSignedInNote] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!customer || !draftReady || prefilled.current) return;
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
        setDeliveryAddress(
          (value) =>
            value ||
            [best.addressLine1, best.addressLine2].filter(Boolean).join(", "),
        );
        if (deliveryZones.some((zone) => zone.id === best.zoneId))
          setDeliveryZoneId((value) => value || best.zoneId);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer, draftReady]);

  const selectedZone = deliveryZones.find((z) => z.id === deliveryZoneId);
  const zonePending = !selectedZone;
  const discountAmount = promo?.valid ? promo.discountAmount : 0;
  const quote = quoteFromZones(deliveryZones, deliveryZoneId);
  const estimate = cartEstimate(cartSubtotal, quote);
  const deliveryFee =
    !selectedZone || cartSubtotal === 0 || promo?.freeDelivery
      ? 0
      : (estimate.deliveryFee ?? 0);
  const payableBeforeFee = cartSubtotal - discountAmount + deliveryFee;
  const method = methods.find((item) => item.code === methodCode);
  const manual = method?.kind === "manual";
  // The server computes the fee again; this is what the customer is shown and asked to send.
  const methodFee =
    method && manual ? paymentFeeOf(method, payableBeforeFee) : 0;
  const totalAmount = payableBeforeFee + methodFee;
  const methodName = (item: PaymentMethodOption) =>
    pick(lang, item.nameBn, item.nameEn);
  const promoText = (result: Pick<PromoValidation, "reason" | "minOrderAmount" | "message">) => {
    const parsed = promoMessageOf(result);
    if (!parsed) return localDigits(result.message, lang);
    return parsed.key === "promoMinOrder"
      ? fill(c.promoMinOrder, { amount: formatBdt(parsed.amount, lang) })
      : c[parsed.key];
  };

  const hasItems = items.length > 0;
  const initiatedCheckout = React.useRef(false);
  const addedPaymentInfo = React.useRef(false);
  React.useEffect(() => {
    if (!hasItems || initiatedCheckout.current) return;
    initiatedCheckout.current = true;
    track("InitiateCheckout", {
      items: items.map((i) => trackItemOf(i.product, i.quantity)),
      value: cartSubtotal,
    });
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
      setPromoMessage(result.valid ? null : result);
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
      setPromoMessage({ message: c.promoFailed });
      return;
    }
    setPromo(result.valid ? result : null);
    setPromoMessage(result);
  };

  const removePromo = () => {
    setPromo(null);
    setPromoMessage(null);
    setPromoInput("");
  };

  const chooseMethod = (code: string) => {
    setMethodCode(code);
    clearFieldError("sender");
    clearFieldError("transaction");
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

  // A message at the top of the form is only useful when it is seen.
  React.useEffect(() => {
    if (error) bringIntoView(errorRef.current);
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0 || !method || submitting) return;

    setError(null);
    const problems = validateCheckout(values, Boolean(manual));
    const first = firstInvalidField(problems);
    if (first) {
      setErrors(
        Object.fromEntries(
          Object.entries(problems).map(([field, problem]) => [
            field,
            problemText(problem),
          ]),
        ),
      );
      focusField(first);
      return;
    }
    setErrors({});
    // The shopper gave a phone and chose how to pay: Meta can match them, and the payment step is reached (once per visit).
    identifyVisitor({ phone: customerPhone, name: customerName.trim() });
    if (!addedPaymentInfo.current) {
      addedPaymentInfo.current = true;
      track("AddPaymentInfo", { items: items.map((i) => trackItemOf(i.product, i.quantity)), value: cartSubtotal });
    }
    setSubmitting(true);

    const fail = (message: string) => {
      setError(message);
      setSubmitting(false);
    };
    const failField = (field: CheckoutField, message: string) => {
      setFieldError(field, message);
      setSubmitting(false);
      focusField(field);
    };

    try {
      const res = await fetch(`${getApiBaseUrl()}/storefront/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": attemptKey.current,
        },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone,
          deliveryZoneId,
          deliveryAddress: combineAddress(deliveryAddress, landmark),
          payment: manual
            ? {
                method: method.code,
                senderNumber: senderNumber.trim(),
                transactionId: cleanTransactionId(transactionId),
              }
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

      const data = (await res.json().catch(() => ({}))) as {
        orderNumber?: string;
        totalAmount?: number;
        code?: string;
      };

      if (!res.ok || !data.orderNumber) {
        // The server answered: a corrected attempt is a new attempt.
        attemptKey.current = crypto.randomUUID();
        if (res.status === 429) {
          const wait = Math.max(
            1,
            Math.ceil(Number(res.headers.get("Retry-After") ?? "60") / 60),
          );
          fail(fill(c.rateLimited, { minutes: num(wait) }));
          return;
        }
        // Payment problems belong to the field they are about; everything else is shown at the top, in Bangla.
        if (data.code === "DUPLICATE_TRANSACTION")
          return failField("transaction", p.transactionDuplicate);
        if (data.code === "INVALID_TRANSACTION_ID")
          return failField("transaction", p.transactionInvalid);
        if (data.code === "INVALID_SENDER_NUMBER")
          return failField("sender", p.senderInvalid);
        const problem = serverProblem(res.status, data.code);
        if (
          problem === "promoInvalid" ||
          problem === "promoExhausted" ||
          problem === "promoMinOrder"
        ) {
          setPromo(null);
          setPromoOpen(true);
        }
        fail(
          problem === "unavailable"
            ? p.unavailable
            : problem === "promoMinOrder"
              ? c.errors.invalid
              : problem === "promoInvalid" || problem === "promoExhausted"
                ? c[problem]
                : problem
                  ? c.errors[problem]
                  : c.failed,
        );
        return;
      }

      // The server's total, not the one this page computed: it is what the customer owes and what Meta and TikTok get.
      track("Purchase", {
        items: items.map((i) => trackItemOf(i.product, i.quantity)),
        value: data.totalAmount ?? totalAmount,
        eventId: data.orderNumber,
      });
      // The confirmation page needs the phone to show the order; it travels in this tab, not in the URL.
      saveOrderAccess(data.orderNumber, {
        phone: normalizeBdMobile(customerPhone) ?? customerPhone,
        etaMinutes: selectedZone?.estimatedMinutes,
      });
      clearDraft();
      setPlaced(true);
      clearCart();
      router.push(`/orders/${encodeURIComponent(data.orderNumber)}`);
    } catch {
      fail(c.network);
    }
  };

  const describe = (field: CheckoutField, ...extra: string[]) =>
    [errors[field] ? `${FIELD_IDS[field]}-error` : null, ...extra]
      .filter(Boolean)
      .join(" ") || undefined;
  const fieldError = (field: CheckoutField) =>
    errors[field] ? (
      <p id={`${FIELD_IDS[field]}-error`} className={errorClass}>
        {errors[field]}
      </p>
    ) : null;

  const ready = hydrated && !placed;

  return (
    <div className="min-h-screen bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-4 sm:mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700"
          >
            <IconArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{c.back}</span>
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{c.title}</h1>
        </div>

        {!ready ? (
          <CartSkeleton label={s.account.loading} />
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white">
            <EmptyCart />
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-12 lg:gap-8">
            {/* Checkout Form */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-6 lg:col-span-7"
            >
              <h2 className="text-lg font-bold text-slate-900">
                {c.formTitle}
              </h2>

              {signedInNote ? (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800"
                >
                  {fill(s.account.prefilled, {
                    phone: localDigits(signedInNote, lang),
                  })}
                </p>
              ) : null}

              <div ref={errorRef} role="alert" className="empty:hidden">
                {error ? (
                  <p className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor={FIELD_IDS.name} className={labelClass}>
                    {c.name} *
                  </label>
                  <input
                    id={FIELD_IDS.name}
                    type="text"
                    required
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      clearFieldError("name");
                    }}
                    onBlur={() => checkField("name")}
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={describe("name")}
                    placeholder={c.namePlaceholder}
                    className={inputClass(Boolean(errors.name))}
                  />
                  {fieldError("name")}
                </div>

                <div>
                  <label htmlFor={FIELD_IDS.phone} className={labelClass}>
                    {c.phone} *
                  </label>
                  <input
                    id={FIELD_IDS.phone}
                    type="tel"
                    required
                    inputMode="tel"
                    autoComplete="tel"
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      clearFieldError("phone");
                    }}
                    onBlur={() => checkField("phone")}
                    aria-invalid={errors.phone ? true : undefined}
                    aria-describedby={describe("phone", "checkout-phone-hint")}
                    placeholder={c.phonePlaceholder}
                    className={inputClass(Boolean(errors.phone))}
                  />
                  {fieldError("phone")}
                  <p id="checkout-phone-hint" className={hintClass}>
                    {c.phoneHint}
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor={FIELD_IDS.zone} className={labelClass}>
                  {c.zone} *
                </label>
                <select
                  id={FIELD_IDS.zone}
                  required
                  value={deliveryZoneId}
                  onChange={(e) => {
                    setDeliveryZoneId(e.target.value);
                    clearFieldError("zone");
                  }}
                  onBlur={() => checkField("zone")}
                  aria-invalid={errors.zone ? true : undefined}
                  aria-describedby={describe("zone", "checkout-zone-help")}
                  className={inputClass(Boolean(errors.zone))}
                >
                  <option value="">{c.zonePlaceholder}</option>
                  {deliveryZones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                    </option>
                  ))}
                </select>
                {fieldError("zone")}
                <p id="checkout-zone-help" className={hintClass}>
                  {selectedZone ? (
                    <>
                      <span className="font-semibold text-slate-800">
                        {fill(c.zoneInfo, {
                          fee:
                            selectedZone.deliveryFee === 0
                              ? c.free
                              : formatBdt(selectedZone.deliveryFee, lang),
                          minutes: num(selectedZone.estimatedMinutes),
                        })}
                      </span>
                      <br />
                    </>
                  ) : null}
                  {c.zoneHelp}
                </p>
              </div>

              <div>
                <label htmlFor={FIELD_IDS.address} className={labelClass}>
                  {c.address} *
                </label>
                <textarea
                  id={FIELD_IDS.address}
                  required
                  rows={3}
                  autoComplete="street-address"
                  value={deliveryAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    clearFieldError("address");
                  }}
                  onBlur={() => checkField("address")}
                  aria-invalid={errors.address ? true : undefined}
                  aria-describedby={describe("address")}
                  placeholder={c.addressPlaceholder}
                  className={inputClass(Boolean(errors.address))}
                />
                {fieldError("address")}
              </div>

              <div>
                <label htmlFor="checkout-landmark" className={labelClass}>
                  {c.landmark}
                </label>
                <input
                  id="checkout-landmark"
                  type="text"
                  autoComplete="off"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder={c.landmarkPlaceholder}
                  className={inputClass(false)}
                />
              </div>

              <div>
                <label htmlFor="checkout-notes" className={labelClass}>
                  {c.notes}
                </label>
                <input
                  id="checkout-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={c.notesPlaceholder}
                  className={inputClass(false)}
                />
              </div>

              {/* Payment */}
              <div
                role="group"
                aria-labelledby="checkout-payment-title"
                className="space-y-3 border-t border-slate-100 pt-5"
              >
                <h2
                  id="checkout-payment-title"
                  className="text-lg font-bold text-slate-900"
                >
                  {p.title}
                </h2>
                {methods.length === 0 ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800"
                  >
                    {p.noMethods}
                  </div>
                ) : (
                  <div
                    className="grid gap-2 sm:grid-cols-2"
                    role="radiogroup"
                    aria-label={p.title}
                  >
                    {methods.map((item) => {
                      const selected = item.code === methodCode;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => chooseMethod(item.code)}
                          className={`flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-3 text-start text-sm transition ${
                            selected
                              ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/15"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                              selected
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.kind === "cod" ? (
                              <IconTruckDelivery
                                className="h-5 w-5"
                                aria-hidden="true"
                              />
                            ) : (
                              <IconDeviceMobile
                                className="h-5 w-5"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-900">
                              {methodName(item)}
                            </span>
                            <span className="block text-xs text-slate-600">
                              {item.kind === "cod"
                                ? p.codHint
                                : item.feeType === "none"
                                  ? p.accountTypes[
                                      item.accountType ?? "personal"
                                    ]
                                  : `${p.accountTypes[item.accountType ?? "personal"]} · ${fill(p.feeBadge, { amount: formatBdt(paymentFeeOf(item, payableBeforeFee), lang) })}`}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {method && manual ? (
                  <ol className="list-none space-y-5 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                    <li className="flex gap-3">
                      <StepBadge label={num(1)} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900">
                          {p.stepCopy}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span
                            className="text-lg font-bold tracking-wide text-slate-900 tabular-nums"
                            dir="ltr"
                          >
                            {localDigits(method.merchantNumber ?? "", lang)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void copyNumber(method.merchantNumber ?? "")
                            }
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                          >
                            {copied ? (
                              <IconCheck
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <IconCopy
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            <span aria-live="polite">
                              {copied ? p.copied : p.copy}
                            </span>
                          </button>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {p.accountTypes[method.accountType ?? "personal"]}
                        </p>
                      </div>
                    </li>
                    <li className="flex gap-3">
                      <StepBadge label={num(2)} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900">
                          {fill(p.stepSend, { method: methodName(method) })}
                        </p>
                        <p className="mt-1.5 text-sm text-slate-700">
                          {p.amountToSend}:{" "}
                          {zonePending ? (
                            <span className="font-medium text-slate-700">
                              {p.amountPending}
                            </span>
                          ) : (
                            <span className="text-lg font-bold text-emerald-800">
                              {formatBdt(totalAmount, lang)}
                            </span>
                          )}
                        </p>
                        {methodFee > 0 ? (
                          <p className="text-xs text-slate-600">
                            {fill(p.fee, { method: methodName(method) })}:{" "}
                            {formatBdt(methodFee, lang)}. {p.feeNote}
                          </p>
                        ) : null}
                        {pick(
                          lang,
                          method.instructionsBn ?? "",
                          method.instructionsEn ?? "",
                        ).trim() ? (
                          <p className="mt-2 whitespace-pre-line rounded-xl bg-white/80 px-3 py-2 text-sm text-slate-700">
                            {pick(
                              lang,
                              method.instructionsBn ?? "",
                              method.instructionsEn ?? "",
                            )}
                          </p>
                        ) : null}
                      </div>
                    </li>
                    <li className="flex gap-3">
                      <StepBadge label={num(3)} />
                      <div className="min-w-0 flex-1 space-y-4">
                        <p className="text-sm font-semibold text-slate-900">
                          {p.stepTrx}
                        </p>
                        <div>
                          <label
                            htmlFor={FIELD_IDS.sender}
                            className={labelClass}
                          >
                            {fill(p.senderNumber, {
                              method: methodName(method),
                            })}{" "}
                            *
                          </label>
                          <input
                            id={FIELD_IDS.sender}
                            type="tel"
                            inputMode="tel"
                            autoComplete="off"
                            value={senderNumber}
                            onChange={(e) => {
                              setSenderNumber(e.target.value);
                              clearFieldError("sender");
                            }}
                            onBlur={() => checkField("sender")}
                            aria-invalid={errors.sender ? true : undefined}
                            aria-describedby={describe("sender")}
                            placeholder={p.senderPlaceholder}
                            className={inputClass(Boolean(errors.sender))}
                          />
                          {fieldError("sender")}
                        </div>
                        <div>
                          <label
                            htmlFor={FIELD_IDS.transaction}
                            className={labelClass}
                          >
                            {p.transactionId} *
                          </label>
                          <input
                            id={FIELD_IDS.transaction}
                            type="text"
                            autoComplete="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            value={transactionId}
                            onChange={(e) => {
                              setTransactionId(e.target.value);
                              clearFieldError("transaction");
                            }}
                            onBlur={() => checkField("transaction")}
                            aria-invalid={errors.transaction ? true : undefined}
                            aria-describedby={describe(
                              "transaction",
                              "checkout-trx-help",
                            )}
                            placeholder={p.transactionPlaceholder}
                            className={`${inputClass(Boolean(errors.transaction))} uppercase placeholder:normal-case`}
                          />
                          {fieldError("transaction")}
                          <p id="checkout-trx-help" className={hintClass}>
                            {p.transactionHelp}
                          </p>
                        </div>
                      </div>
                    </li>
                  </ol>
                ) : null}
              </div>

              {/* Trust strip */}
              <ul className="grid gap-2 rounded-2xl bg-slate-50 p-3 text-sm text-slate-800 sm:grid-cols-2">
                {method?.kind === "cod" ? (
                  <li className="flex items-center gap-2">
                    <IconCash
                      className="h-5 w-5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <span>{c.trustCod}</span>
                  </li>
                ) : null}
                <li className="flex items-center gap-2">
                  <IconTruckDelivery
                    className="h-5 w-5 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>
                    {selectedZone
                      ? fill(c.trustDelivery, {
                          minutes: num(selectedZone.estimatedMinutes),
                        })
                      : c.trustDeliveryGeneric}
                  </span>
                </li>
                {hotline ? (
                  <li className="flex items-center gap-2">
                    <IconPhone
                      className="h-5 w-5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <a
                      href={telHref(hotline)}
                      className="font-semibold text-emerald-800 underline"
                    >
                      {fill(c.trustCall, {
                        number: localDigits(hotline, lang),
                      })}
                    </a>
                  </li>
                ) : null}
                {whatsapp ? (
                  <li className="flex items-center gap-2">
                    <IconBrandWhatsapp
                      className="h-5 w-5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <a
                      href={whatsapp}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-emerald-800 underline"
                    >
                      {c.trustWhatsapp}
                    </a>
                  </li>
                ) : null}
              </ul>

              <button
                type="submit"
                disabled={submitting || !method}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <IconLock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? c.processing
                    : zonePending
                      ? c.submitNoTotal
                      : fill(c.submit, { total: formatBdt(totalAmount, lang) })}
                </span>
              </button>
            </form>

            {/* Order Summary: on a phone it comes first and folds away */}
            <aside className="order-first h-fit rounded-3xl border border-slate-200/80 bg-white shadow-xs lg:sticky lg:top-24 lg:order-0 lg:col-span-5">
              <button
                type="button"
                aria-expanded={summaryOpen}
                aria-controls="checkout-summary"
                onClick={() => setSummaryOpen((open) => !open)}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-start lg:hidden"
              >
                <span className="flex items-center gap-2 text-base font-bold text-slate-900">
                  {c.summaryToggle}
                  <IconChevronDown
                    className={`h-4 w-4 text-slate-600 transition ${summaryOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="text-base font-bold text-emerald-700">
                  {formatBdt(totalAmount, lang)}
                </span>
              </button>

              <div
                id="checkout-summary"
                className={`${summaryOpen ? "block" : "hidden"} border-t border-slate-100 p-4 sm:p-6 lg:block lg:border-t-0`}
              >
                <h2 className="hidden text-lg font-bold text-slate-900 lg:block">
                  {fill(c.summary, { count: num(items.length) })}
                </h2>

                <div className="divide-y divide-slate-100 lg:mt-4">
                  {items.map(({ product, quantity }) => {
                    const img = resolveMediaUrl(product.primaryImage);
                    return (
                      <div
                        key={product.variantId}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                            {img ? (
                              <img
                                src={img}
                                alt={product.name}
                                width={44}
                                height={44}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <IconPackage
                                className="h-5 w-5"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              {product.name}
                            </p>
                            <p className="text-xs text-slate-600">
                              {variantTitleOf(product, lang)
                                ? `${variantTitleOf(product, lang)} · `
                                : ""}
                              {product.approximateWeight
                                ? `${s.variant.approximateBadge} `
                                : ""}
                              {pick(
                                lang,
                                product.unitLabelBn,
                                product.unitLabelEn,
                              )}{" "}
                              × {num(quantity)}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-bold text-slate-900">
                          {formatBdt(product.price * quantity, lang)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3">
                  <FreeDeliveryProgress
                    remaining={
                      promo?.freeDelivery ? 0 : estimate.remainingForFree
                    }
                    percent={
                      promo?.freeDelivery ? 100 : estimate.progressPercent
                    }
                  />
                </div>

                <div className="mt-4 border-t border-slate-200 pt-4">
                  {promo?.valid ? (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm">
                      <span className="font-semibold text-emerald-900">
                        {promo.code}
                        {promo.name ? ` • ${promo.name}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={removePromo}
                        className="min-h-9 px-2 text-xs font-semibold text-slate-700 hover:text-danger-700"
                      >
                        {c.remove}
                      </button>
                    </div>
                  ) : promoOpen || promoMessage ? (
                    <div>
                      <label htmlFor="checkout-promo" className={labelClass}>
                        {c.promo}
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="checkout-promo"
                          type="text"
                          autoComplete="off"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void applyPromo();
                            }
                          }}
                          placeholder={c.promoPlaceholder}
                          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base uppercase placeholder:normal-case placeholder:text-slate-500 focus-visible:border-emerald-600 sm:py-2.5 sm:text-sm"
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
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPromoOpen(true)}
                      aria-expanded={false}
                      className="min-h-9 text-sm font-semibold text-emerald-800 underline"
                    >
                      {c.promoToggle}
                    </button>
                  )}
                  {promoMessage ? (
                    <p
                      role="status"
                      className={`mt-1.5 text-sm ${promo?.valid ? "text-emerald-800" : "text-danger-700"}`}
                    >
                      {promoText(promoMessage)}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-sm">
                  <div className="flex justify-between text-slate-700">
                    <span>{c.subtotal}</span>
                    <span className="font-medium text-slate-900">
                      {formatBdt(cartSubtotal, lang)}
                    </span>
                  </div>
                  {discountAmount > 0 ? (
                    <div className="flex justify-between text-slate-700">
                      <span>{c.promoDiscount}</span>
                      <span className="font-medium text-emerald-800">
                        -{formatBdt(discountAmount, lang)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-slate-700">
                    <span>{c.delivery}</span>
                    <span className="font-medium text-emerald-800">
                      {zonePending
                        ? c.deliveryPickZone
                        : deliveryFee === 0
                          ? c.free
                          : formatBdt(deliveryFee, lang)}
                    </span>
                  </div>
                  {methodFee > 0 && method ? (
                    <div className="flex justify-between text-slate-700">
                      <span>{fill(p.fee, { method: methodName(method) })}</span>
                      <span className="font-medium text-slate-900">
                        {formatBdt(methodFee, lang)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                    <span>{c.total}</span>
                    <span>{formatBdt(totalAmount, lang)}</span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

function StepBadge({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white"
    >
      {label}
    </span>
  );
}
