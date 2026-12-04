import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/product-detail-client";
import { getServerText } from "@/lib/server-lang";
import { fill } from "@/lib/text-utils";
import { fetchStorefrontProductBySlug, fetchStorefrontSettings, resolveMediaUrl } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [data, settings, { s }] = await Promise.all([fetchStorefrontProductBySlug(slug), fetchStorefrontSettings(), getServerText()]);

  if (!data) {
    return { title: `${s.product.notFoundTitle} | ${settings.storeName}` };
  }

  const { product } = data;
  const title = product.seoTitle ?? `${product.name} | ${settings.storeName}`;
  const description =
    product.seoDescription ??
    product.shortDescription ??
    product.description ??
    fill(s.product.metaDescription, { name: settings.storeName });
  const ogImage = resolveMediaUrl(product.ogImage ?? product.primaryImage);

  return {
    title,
    description,
    keywords: product.seoKeywords ?? undefined,
    alternates: product.canonicalUrl
      ? { canonical: product.canonicalUrl }
      : undefined,
    openGraph: {
      title: product.ogTitle ?? title,
      description: product.ogDescription ?? description,
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await fetchStorefrontProductBySlug(slug);

  if (!data) {
    notFound();
  }

  return (
    <ProductDetailClient
      product={data.product}
      relatedProducts={data.relatedProducts}
    />
  );
}
