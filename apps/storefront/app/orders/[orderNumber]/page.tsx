import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { OrderView } from "@/components/order-view";
import { getServerText } from "@/lib/server-lang";
import { fetchOrderByNumber } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

export default async function OrderTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ phone?: string }>;
}) {
  const { orderNumber } = await params;
  const { phone } = await searchParams;
  const requestHeaders = await headers();
  const visitorIp = requestHeaders.get("cf-connecting-ip") ?? requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined;
  const order = phone ? await fetchOrderByNumber(orderNumber, phone, visitorIp) : null;

  if (!order) {
    notFound();
  }

  const { lang } = await getServerText();

  return (
    <div>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <OrderView order={order} lang={lang} />
      </main>
    </div>
  );
}
