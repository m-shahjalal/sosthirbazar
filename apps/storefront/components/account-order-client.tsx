"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconArrowLeft } from "@tabler/icons-react";
import { accountApi, AccountError } from "@/lib/account-api";
import { useAccount } from "@/lib/account-context";
import type { OrderDetailResponse } from "@/lib/storefront-api";
import { useStoreText } from "@/lib/text";
import { OrderView } from "./order-view";

export function AccountOrderClient({ orderNumber }: { orderNumber: string }) {
  const router = useRouter();
  const { customer } = useAccount();
  const { lang, s } = useStoreText();
  const t = s.account;
  const [order, setOrder] = React.useState<OrderDetailResponse | null>(null);
  const [problem, setProblem] = React.useState<"missing" | "failed" | null>(null);

  React.useEffect(() => {
    if (customer === null) router.replace(`/login?next=${encodeURIComponent(`/account/orders/${orderNumber}`)}`);
  }, [customer, orderNumber, router]);

  React.useEffect(() => {
    if (!customer) return;
    let live = true;
    accountApi
      .order(orderNumber)
      .then((result) => live && setOrder(result))
      .catch((e) => live && setProblem(e instanceof AccountError && e.status === 404 ? "missing" : "failed"));
    return () => {
      live = false;
    };
  }, [customer, orderNumber]);

  return (
    <div className="min-h-screen bg-[#f8faf9]">
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link href="/account" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700">
          <IconArrowLeft className="h-3.5 w-3.5" />
          {t.backToOrders}
        </Link>
        {order ? (
          <OrderView order={order} lang={lang} />
        ) : problem ? (
          <div role="alert" className="rounded-2xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-700">
            {problem === "missing" ? t.notFound : t.loadError}
          </div>
        ) : (
          <p role="status" className="py-20 text-center text-sm text-slate-500">
            {t.loading}
          </p>
        )}
      </main>
    </div>
  );
}
