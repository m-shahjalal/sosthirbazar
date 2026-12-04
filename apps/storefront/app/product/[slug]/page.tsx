import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { ProductDetailClient } from "@/components/product-detail-client";
import { getServerText } from "@/lib/server-lang";
import { fill } from "@/lib/text-utils";
import { fetchStorefrontProductBySlug, fetchStorefrontSettings } from "@/lib/storefront-api";
import { categoryHref } from "@/lib/category-tree";
import { absoluteImageUrl, getSiteOrigin } from "@/lib/site";
import { breadcrumbJsonLd, productJsonLd } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [data, settings, { s }, origin] = await Promise.all([fetchStorefrontProductBySlug(slug), fetchStorefrontSettings(), getServerText(), getSiteOrigin()]);

  if (!data) {
    return { title: s.product.notFoundTitle, robots: { index: false } };
  }

  const { product } = data;
  // The layout adds " | brand" to the product name; a title the admin wrote is used as it is.
  const title = product.seoTitle ? { absolute: product.seoTitle } : product.name;
  const shareTitle = product.seoTitle ?? `${product.name} | ${settings.storeName}`;
  const description =
    product.seoDescription ??
    product.shortDescription ??
    product.description ??
    fill(s.product.metaDescription, { name: settings.storeName });
  const ogImage = absoluteImageUrl(product.ogImage ?? product.primaryImage, origin);

  return {
    title,
    description,
    keywords: product.seoKeywords ?? undefined,
    alternates: product.canonicalUrl
      ? { canonical: product.canonicalUrl }
      : undefined,
    openGraph: {
      title: product.ogTitle ?? shareTitle,
      siteName: settings.storeName,
      type: "website",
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
  const [data, settings, { s }, origin] = await Promise.all([fetchStorefrontProductBySlug(slug), fetchStorefrontSettings(), getServerText(), getSiteOrigin()]);

  if (!data) {
    notFound();
  }

  const { product } = data;
  return (
    <>
      <JsonLd
        data={[
          productJsonLd({ product, brand: settings.storeName, origin }),
          breadcrumbJsonLd(
            [
              { name: s.pages.home, href: "/" },
              { name: product.categoryName, href: categoryHref(product.categorySlug) },
              { name: product.name, href: `/product/${encodeURIComponent(product.slug)}` },
            ],
            origin,
          ),
        ]}
      />
      <ProductDetailClient product={product} relatedProducts={data.relatedProducts} />
    </>
  );
}
