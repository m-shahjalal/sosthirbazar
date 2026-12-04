import type { Metadata } from "next";
import { OrderLookupClient } from "@/components/order-lookup-client";
import { getServerText } from "@/lib/server-lang";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await getServerText();
  return { title: s.orderPage.badge, robots: { index: false } };
}

export default async function OrderTrackingPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <OrderLookupClient orderNumber={orderNumber} />
    </div>
  );
}
