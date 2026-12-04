import type { StorefrontProductDetail } from "./storefront-api";
import { absoluteImageUrl } from "./site";

type Json = Record<string, unknown>;

/** JSON for a `<script type="application/ld+json">`: "<" is escaped so no value can close the tag. */
export function jsonLd(data: Json): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

const IN_STOCK = "https://schema.org/InStock";
const OUT_OF_STOCK = "https://schema.org/OutOfStock";

export interface ProductLdInput {
  product: StorefrontProductDetail;
  brand: string;
  origin: string | null;
}

/** schema.org Product: one Offer for one variant, an AggregateOffer (low and high price) for several. */
export function productJsonLd({ product, brand, origin }: ProductLdInput): Json {
  const url = origin ? `${origin}/product/${encodeURIComponent(product.slug)}` : undefined;
  const variants = product.variants;
  const images = [...new Set([...product.images.map((image) => image.url), ...(product.images.length === 0 && product.primaryImage ? [product.primaryImage] : [])].map((value) => absoluteImageUrl(value, origin)).filter((value): value is string => Boolean(value)))];
  const description = product.shortDescription ?? product.description ?? undefined;
  const common = { priceCurrency: "BDT", itemCondition: "https://schema.org/NewCondition", ...(url ? { url } : {}) };
  const offer = (variant: (typeof variants)[number]): Json => ({
    "@type": "Offer",
    ...common,
    price: variant.price,
    availability: variant.inStock ? IN_STOCK : OUT_OF_STOCK,
    ...(variant.sku ? { sku: variant.sku } : {}),
  });
  let offers: Json;
  if (variants.length > 1) {
    const prices = variants.map((variant) => variant.price);
    offers = {
      "@type": "AggregateOffer",
      ...common,
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: variants.length,
      availability: variants.some((variant) => variant.inStock) ? IN_STOCK : OUT_OF_STOCK,
    };
  } else if (variants.length === 1) {
    offers = offer(variants[0]!);
  } else {
    offers = { "@type": "Offer", ...common, price: product.priceFrom, availability: product.inStock ? IN_STOCK : OUT_OF_STOCK };
  }
  const sku = variants.length === 1 ? variants[0]!.sku : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(description ? { description } : {}),
    ...(images.length > 0 ? { image: images } : {}),
    ...(sku ? { sku } : {}),
    brand: { "@type": "Brand", name: brand },
    offers,
  };
}

/** schema.org BreadcrumbList; relative hrefs become absolute when the origin is known, and the last crumb may have no link. */
export function breadcrumbJsonLd(crumbs: ReadonlyArray<{ name: string; href?: string }>, origin: string | null): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      ...(crumb.href && origin ? { item: `${origin}${crumb.href}` } : {}),
    })),
  };
}

/** Organization and WebSite (with a sitemap search box) for the whole shop. Null without a known origin. */
export function siteJsonLd(input: { name: string; origin: string | null; logo: string | null; phone: string; email: string }): Json[] | null {
  const { name, origin } = input;
  if (!origin) return null;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name,
      url: origin,
      ...(input.logo ? { logo: input.logo } : {}),
      ...(input.email ? { email: input.email } : {}),
      ...(input.phone ? { telephone: input.phone } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name,
      url: origin,
      potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${origin}/products?q={search_term_string}` }, "query-input": "required name=search_term_string" },
    },
  ];
}
