import type { Metadata } from "next";
import { getServerText } from "@/lib/server-lang";
import { CheckoutClient } from "@/components/checkout-client";
import { fetchPaymentMethods, fetchStorefrontCatalog } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await getServerText();
  return { title: s.checkout.title, robots: { index: false } };
}

export default async function CheckoutPage() {
  const [catalog, paymentMethods] = await Promise.all([fetchStorefrontCatalog(), fetchPaymentMethods()]);
  const deliveryZones = catalog?.deliveryZones ?? [
    {
      id: "zone-dhanmondi",
      name: "ধানমন্ডি ও কলাবাগান",
      city: "Dhaka",
      deliveryFee: 50,
      freeDeliveryThreshold: 1000,
      estimatedMinutes: 45,
    },
  ];

  return <CheckoutClient deliveryZones={deliveryZones} paymentMethods={paymentMethods} />;
}
