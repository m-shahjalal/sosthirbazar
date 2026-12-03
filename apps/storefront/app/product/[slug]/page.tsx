import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { fetchStorefrontProductBySlug, resolveMediaUrl } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchStorefrontProductBySlug(slug);

  if (!data) {
    return {
      title: "পণ্য পাওয়া যায়নি | স্বস্তির বাজার",
    };
  }

  const { product } = data;
  const title = product.seoTitle ?? `${product.name} | স্বস্তির বাজার`;
  const description =
    product.seoDescription ??
    product.shortDescription ??
    product.description ??
    "স্বস্তির বাজার থেকে তাজা গ্রোসারি অর্ডার করুন।";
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
