import type { Metadata } from "next";
import { getServerText } from "@/lib/server-lang";
import { LoginClient } from "@/components/login-client";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await getServerText();
  return { title: s.login.title, robots: { index: false } };
}

export default function LoginPage() {
  return <LoginClient />;
}
