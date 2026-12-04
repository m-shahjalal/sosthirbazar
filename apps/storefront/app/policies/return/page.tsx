import type { Metadata } from "next";
import Link from "next/link";
import { IconRefresh } from "@tabler/icons-react";
import { PolicyPage } from "@/components/policy-page";
import { getServerText } from "@/lib/server-lang";
import { fetchStorefrontSettings } from "@/lib/storefront-api";
import { fill } from "@/lib/text-utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [{ s }, settings] = await Promise.all([getServerText(), fetchStorefrontSettings()]);
  const text = s.policies.returns;
  return { title: fill(text.metaTitle, { name: settings.storeName }), description: fill(text.metaDescription, { name: settings.storeName }) };
}

export default async function ReturnPolicyPage() {
  const [{ s }, settings] = await Promise.all([getServerText(), fetchStorefrontSettings()]);
  const text = s.policies.returns;
  return (
    <PolicyPage
      back={s.policies.back}
      title={text.title}
      name={settings.storeName}
      sections={text.sections}
      icon={
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100">
          <IconRefresh className="h-6 w-6 text-amber-700" aria-hidden="true" />
        </span>
      }
      footer={
        <Link href="/contact" className="inline-flex min-h-11 items-center font-medium text-emerald-700 hover:underline">
          {text.contactLink}
        </Link>
      }
    />
  );
}
