"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconLogout, IconMapPin, IconPackage, IconRepeat } from "@tabler/icons-react";
import {
  accountApi,
  type AccountAddress,
  type AccountOrderList,
} from "@/lib/account-api";
import { useAccount } from "@/lib/account-context";
import { useCart } from "@/lib/cart-context";
import { loadReorderPlan, saveReorderNotice } from "@/lib/reorder";
import { formatBdt } from "@/lib/storefront-api";
import { fill, useStoreText } from "@/lib/text";
import { localDigits } from "@/lib/text-utils";

const STATUSES = ["pending", "confirmed", "processing", "out_for_delivery", "delivered", "cancelled", "refunded"] as const;

const badgeClass: Record<string, string> = {
  delivered: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-danger-50 text-danger-700",
  refunded: "bg-danger-50 text-danger-700",
  out_for_delivery: "bg-emerald-100 text-emerald-800",
};

export function AccountClient() {
  const router = useRouter();
  const { customer, setCustomer, signOut } = useAccount();
  const { addItem } = useCart();
  const { lang, s } = useStoreText();
  const t = s.account;
  const locale = lang === "bn" ? "bn-BD" : "en-US";
  const number = (value: number) => value.toLocaleString(locale);

  const [status, setStatus] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [list, setList] = React.useState<AccountOrderList | null>(null);
  const [addresses, setAddresses] = React.useState<AccountAddress[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [name, setName] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [reload, setReload] = React.useState(0);
  const [reordering, setReordering] = React.useState<string | null>(null);
  const [reorderProblem, setReorderProblem] = React.useState<"none" | "failed" | null>(null);

  React.useEffect(() => {
    if (customer === null) router.replace("/login?next=/account");
  }, [customer, router]);

  React.useEffect(() => {
    if (customer) setName(customer.name);
  }, [customer]);

  React.useEffect(() => {
    if (!customer) return;
    let live = true;
    setFailed(false);
    accountApi
      .orders(page, status)
      .then((result) => live && setList(result))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [customer, page, status, reload]);

  React.useEffect(() => {
    if (!customer) return;
    let live = true;
    accountApi
      .addresses()
      .then((rows) => live && setAddresses(rows))
      .catch(() => live && setAddresses([]));
    return () => {
      live = false;
    };
  }, [customer]);

  const pages = Math.max(1, Math.ceil((list?.total ?? 0) / 10));
  const dateText = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (next.length < 2 || next === customer?.name) return;
    try {
      setCustomer(await accountApi.rename(next));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch {
      setFailed(true);
    }
  };

  /** Puts the order's items that are still sold into the cart at today's price, then opens the cart. */
  const reorder = async (orderNumber: string) => {
    setReordering(orderNumber);
    setReorderProblem(null);
    try {
      const order = await accountApi.order(orderNumber);
      const plan = await loadReorderPlan(order.items);
      if (!plan) throw new Error("catalog");
      if (plan.lines.length === 0) {
        setReorderProblem("none");
        return;
      }
      for (const { line, quantity } of plan.lines) addItem(line, quantity);
      if (plan.unavailable.length > 0) saveReorderNotice(plan.unavailable);
      router.push("/cart");
    } catch {
      setReorderProblem("failed");
    } finally {
      setReordering(null);
    }
  };

  const logout = async () => {
    await signOut();
    router.replace("/");
  };

  return (
    <div className="min-h-screen bg-[#f8faf9]">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        {!customer ? (
          <p role="status" className="py-20 text-center text-sm text-slate-500">
            {t.loading}
          </p>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-emerald-700">{fill(t.hello, { name: customer.name })}</p>
                <h1 className="text-2xl font-bold text-slate-900">{t.title}</h1>
                <p className="mt-1 text-sm text-slate-500">{fill(t.description, { phone: localDigits(customer.phone.replace(/^\+880/, "0"), lang) })}</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-danger-200 hover:text-danger-700"
              >
                <IconLogout className="h-4 w-4" />
                {t.signOut}
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <section aria-labelledby="account-orders" className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-6">
                <h2 id="account-orders" className="sr-only">
                  {t.title}
                </h2>
                <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t.status}>
                  {["", ...STATUSES.filter((value) => (list?.facets.status?.[value] ?? 0) > 0 || value === status)].map((value) => {
                    const active = value === status;
                    return (
                      <button
                        key={value || "all"}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setStatus(value);
                          setPage(1);
                        }}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          active ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {value ? t.statuses[value as keyof typeof t.statuses] : t.filterAll}
                        {value === "" && list ? ` (${number(list.all)})` : ""}
                      </button>
                    );
                  })}
                </div>

                {reorderProblem ? (
                  <p role="alert" className="mb-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                    {reorderProblem === "none" ? t.reorderNone : t.reorderFailed}
                  </p>
                ) : null}

                {failed ? (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                    <span>{t.loadError}</span>
                    <button type="button" onClick={() => setReload((value) => value + 1)} className="font-semibold underline">
                      {t.retry}
                    </button>
                  </div>
                ) : !list ? (
                  <p role="status" className="py-10 text-center text-sm text-slate-500">
                    {t.loading}
                  </p>
                ) : list.rows.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 py-12 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <IconPackage className="h-6 w-6" />
                    </span>
                    <p className="font-bold text-slate-900">{t.noOrders}</p>
                    <p className="max-w-xs text-sm text-slate-500">{t.noOrdersDescription}</p>
                    <Link href="/" className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                      {t.startShopping}
                    </Link>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {list.rows.map((order) => (
                      <li key={order.orderNumber}>
                        <Link
                          href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                          aria-label={`${t.view}: ${order.orderNumber}`}
                          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-2 pb-2 pt-3.5 transition hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="font-bold tabular-nums text-slate-900">#{order.orderNumber}</p>
                            <p className="text-xs text-slate-500">
                              {dateText(order.placedAt)} · {fill(t.items, { count: number(order.itemCount) })}
                            </p>
                          </div>
                          <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badgeClass[order.orderStatus] ?? "bg-amber-50 text-amber-700"}`}>
                              {t.statuses[order.orderStatus as keyof typeof t.statuses] ?? order.orderStatus}
                            </span>
                            <span className="min-w-20 text-end font-bold tabular-nums text-slate-900">{formatBdt(order.totalAmount, lang)}</span>
                          </div>
                        </Link>
                        <div className="px-2 pb-3">
                          <button
                            type="button"
                            disabled={reordering !== null}
                            onClick={() => void reorder(order.orderNumber)}
                            aria-label={`${t.reorder}: ${order.orderNumber}`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <IconRepeat className="h-4 w-4" aria-hidden="true" />
                            {reordering === order.orderNumber ? t.reorderBusy : t.reorder}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {list && pages > 1 ? (
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 text-sm">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage(page - 1)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
                    >
                      {t.previous}
                    </button>
                    <span className="text-slate-500 tabular-nums">{fill(t.page, { page: number(page), pages: number(pages) })}</span>
                    <button
                      type="button"
                      disabled={page >= pages}
                      onClick={() => setPage(page + 1)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
                    >
                      {t.next}
                    </button>
                  </div>
                ) : null}
              </section>

              <aside className="space-y-6">
                <form onSubmit={saveName} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <label htmlFor="account-name" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {t.yourName}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="account-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={120}
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus-visible:border-emerald-600"
                    />
                    <button
                      type="submit"
                      disabled={name.trim().length < 2 || name.trim() === customer.name}
                      className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-40"
                    >
                      {t.saveName}
                    </button>
                  </div>
                  <div role="status">{saved ? <p className="mt-2 text-xs font-semibold text-emerald-700">{t.saved}</p> : null}</div>
                </form>

                <section aria-labelledby="account-addresses" className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <h2 id="account-addresses" className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <IconMapPin className="h-4 w-4 text-emerald-600" />
                    {t.addresses}
                  </h2>
                  {addresses && addresses.length === 0 ? (
                    <p className="text-sm text-slate-500">{t.noAddresses}</p>
                  ) : (
                    <ul className="space-y-2">
                      {(addresses ?? []).map((address) => (
                        <li key={address.id} className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{address.zoneName}</span>
                            {address.isDefault ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{t.defaultAddress}</span>
                            ) : null}
                          </div>
                          <p className="text-slate-600">{[address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(", ")}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
