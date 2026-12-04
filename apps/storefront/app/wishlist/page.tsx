import type { Metadata } from "next";
import { WishlistPageClient } from "@/components/saved-products";
import { getServerText } from "@/lib/server-lang";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await getServerText();
  return { title: s.saved.metaTitle, robots: { index: false } };
}

export default function WishlistPage() {
  return <WishlistPageClient />;
}
