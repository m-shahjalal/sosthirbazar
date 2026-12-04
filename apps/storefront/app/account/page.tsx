import type { Metadata } from "next";
import { getServerText } from "@/lib/server-lang";
import { AccountClient } from "@/components/account-client";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await getServerText();
  return { title: s.account.title, robots: { index: false } };
}

export default function AccountPage() {
  return <AccountClient />;
}
