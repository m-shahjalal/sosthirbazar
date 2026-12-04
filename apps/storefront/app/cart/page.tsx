import type { Metadata } from "next";
import { CartPageClient } from "@/components/cart-page-client";
import { getServerText } from "@/lib/server-lang";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await getServerText();
  return { title: s.cart.metaTitle, robots: { index: false } };
}

export default function CartPage() {
  return <CartPageClient />;
}
