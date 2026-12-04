import Link from "next/link";
import {
  IconCheck,
  IconClock,
  IconDeviceMobile,
  IconMapPin,
  IconPackage,
  IconPhone,
  IconTruckDelivery,
} from "@tabler/icons-react";
import type { Locale } from "@bagdad/i18n";
import { messages } from "@bagdad/i18n/catalog";
import { CopyOrderNumber } from "@/components/copy-order-number";
import { formatBdt, type OrderDetailResponse } from "@/lib/storefront-api";
import { fill, localDigits, pick } from "@/lib/text-utils";

const STATUS_STEPS = ["pending", "confirmed", "processing", "out_for_delivery", "delivered"] as const;

/** One order as the customer sees it: status steps, payment note, address, items and totals. Shared by the tracking page and "My orders". */
export function OrderView({
  order,
  lang,
  confirmation,
}: {
  order: OrderDetailResponse;
  lang: Locale;
  /** Set right after checkout: shows what happens next. `etaMinutes` is the chosen zone's estimate, when known. */
  confirmation?: { etaMinutes?: number };
}) {
  const s = messages[lang].storefront;
  const t = s.orderPage;
  const pay = s.orderPayment;
  const number = (value: number) => value.toLocaleString(lang === "bn" ? "bn-BD" : "en-US");

  const currentStepIndex = (STATUS_STEPS as readonly string[]).indexOf(order.orderStatus);
  const methodName = pick(lang, order.paymentMethodNameBn ?? "", order.paymentMethodNameEn ?? "");
  const manual = order.paymentMethod !== "cod";
  const paymentNote =
    order.paymentStatus === "paid"
      ? pay.paid
      : order.paymentStatus === "refunded"
        ? pay.refunded
        : order.paymentStatus === "failed"
          ? pay.failed
          : manual
            ? pay.pending
            : pay.cod;

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <IconCheck className="h-3.5 w-3.5" />
              <span>{t.badge}</span>
            </span>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              {fill(t.title, { number: order.orderNumber })}
            </h1>
            <div className="mt-3">
              <CopyOrderNumber orderNumber={order.orderNumber} />
              {confirmation ? null : (
                <p className="mt-2 max-w-md text-sm text-slate-600">
                  {s.track.trackingNote}{" "}
                  <Link href="/track" className="font-semibold text-emerald-700 underline">{s.track.trackLink}</Link>
                </p>
              )}
            </div>
          </div>
          <div className="text-start sm:text-end">
            <p className="text-xs text-slate-500">{t.total}</p>
            <p className="text-xl font-bold text-emerald-700">
              {formatBdt(order.totalAmount, lang)}
            </p>
          </div>
        </div>

        {confirmation ? (
          <section aria-labelledby="order-next-steps" className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
            <h2 id="order-next-steps" className="text-sm font-bold text-emerald-900">{t.nextTitle}</h2>
            <ul className="mt-2 space-y-1.5 text-sm text-emerald-900">
              <li className="flex items-start gap-2">
                <IconPhone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{t.nextCall}</span>
              </li>
              <li className="flex items-start gap-2">
                <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{confirmation.etaMinutes ? fill(t.nextEta, { minutes: number(confirmation.etaMinutes) }) : t.nextEtaGeneric}</span>
              </li>
              <li className="flex items-start gap-2">
                <IconTruckDelivery className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>
                  {t.nextTrack}{" "}
                  <Link href="/track" className="font-semibold underline">{s.track.trackLink}</Link>
                </span>
              </li>
            </ul>
          </section>
        ) : null}

        {/* Status Timeline */}
        {order.orderStatus === "cancelled" ? (
          <div className="my-6 rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm font-semibold text-danger-700">
            {t.cancelled}
          </div>
        ) : (
          <div className="my-7 grid grid-cols-5 gap-2">
            {STATUS_STEPS.map((step, idx) => {
              const done = idx <= (currentStepIndex === -1 ? 0 : currentStepIndex);
              return (
                <div key={step} className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold ${
                      done
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {done ? <IconCheck className="h-4 w-4" /> : number(idx + 1)}
                  </div>
                  <span
                    className={`mt-2 text-[11px] font-semibold ${
                      done ? "text-emerald-800" : "text-slate-400"
                    }`}
                  >
                    {t.steps[step]}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Payment waiting for the store to check it */}
        {manual && order.paymentStatus === "pending" && order.orderStatus !== "cancelled" ? (
          <div role="status" className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <IconClock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">{pay.pending}</p>
              <p className="mt-0.5 text-xs">{pay.pendingNote}</p>
            </div>
          </div>
        ) : null}
        {manual && order.paymentStatus === "failed" && order.orderStatus !== "cancelled" ? (
          <div role="alert" className="mb-6 rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm font-semibold text-danger-700">
            {pay.failed}
          </div>
        ) : null}

        {/* Delivery Info */}
        <div className="grid gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-xs text-slate-600 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <IconPhone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold text-slate-800">{order.customerName}</p>
              <p>{localDigits(order.customerPhone.replace(/^\+880/, "0"), lang)}</p>
            </div>
          </div>
          <div className="flex items-start gap-2 sm:col-span-2">
            <IconMapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold text-slate-800">{t.address}</p>
              <p>{order.shippingAddress}</p>
            </div>
          </div>
        </div>

        {/* Items */}
        <div className="mt-6">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <IconPackage className="h-4 w-4 text-emerald-600" />
            <span>{t.items}</span>
          </h2>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 px-4">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {item.variantTitle ? `${item.productName} - ${item.variantTitle}` : item.productName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.unitLabel} × {number(item.quantity)}
                  </p>
                </div>
                <span className="font-bold text-slate-900">
                  {formatBdt(item.totalPrice, lang)}
                </span>
              </div>
            ))}
          </div>
          <dl className="mt-4 space-y-1.5 text-sm text-slate-600">
            <div className="flex justify-between">
              <dt>{t.subtotal}</dt>
              <dd className="font-medium text-slate-900">{formatBdt(order.subtotalAmount, lang)}</dd>
            </div>
            {order.discountAmount > 0 ? (
              <div className="flex justify-between">
                <dt>{t.discount}</dt>
                <dd className="font-medium text-emerald-700">-{formatBdt(order.discountAmount, lang)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt>{t.delivery}</dt>
              <dd className="font-medium text-slate-900">{order.deliveryFee === 0 ? t.free : formatBdt(order.deliveryFee, lang)}</dd>
            </div>
            {order.paymentFee > 0 ? (
              <div className="flex justify-between">
                <dt>{fill(pay.paymentFee, { method: methodName })}</dt>
                <dd className="font-medium text-slate-900">{formatBdt(order.paymentFee, lang)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
              <dt>{t.total}</dt>
              <dd>{formatBdt(order.totalAmount, lang)}</dd>
            </div>
          </dl>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {manual ? (
              <IconDeviceMobile className="h-4 w-4 text-emerald-600" />
            ) : (
              <IconTruckDelivery className="h-4 w-4 text-emerald-600" />
            )}
            <span>
              {fill(pay.method, { method: methodName || (manual ? order.paymentMethod : "") })}
              {manual && order.paymentMerchantNumber ? ` · ${fill(pay.sentTo, { number: order.paymentMerchantNumber })}` : ""}
              {` · ${paymentNote}`}
            </span>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {t.shopMore}
          </Link>
        </div>
      </div>
  );
}
