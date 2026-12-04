import { headers } from "next/headers";

/** A clean origin ("https://shop.example", no path or trailing slash) from a URL-ish string, or null when it is not an http(s) URL. */
export function cleanOrigin(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

/**
 * The public origin of the shop: `NEXT_PUBLIC_SITE_URL` when set, otherwise the host the request came in on (so previews and
 * local development work with no configuration). Null when neither is known; callers then leave absolute URLs out.
 */
export function resolveSiteOrigin(configured: string | undefined, host: string | null, proto: string | null): string | null {
  const fixed = cleanOrigin(configured);
  if (fixed) return fixed;
  if (!host) return null;
  const scheme = proto === "http" || proto === "https" ? proto : host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  return cleanOrigin(`${scheme}://${host}`);
}

export async function getSiteOrigin(): Promise<string | null> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  return resolveSiteOrigin(process.env.NEXT_PUBLIC_SITE_URL, host, list.get("x-forwarded-proto"));
}

/**
 * An absolute URL for a picture in a link preview (og:image). Uploaded pictures (`/media/...`) live on the media origin
 * (`NEXT_PUBLIC_MEDIA_URL`, or the API origin the storefront already reads from); nothing is guessed when neither is configured.
 */
export function absoluteImageUrl(url: string | null | undefined, siteOrigin: string | null, env: { media?: string; api?: string } = { media: process.env.NEXT_PUBLIC_MEDIA_URL, api: process.env.NEXT_PUBLIC_API_URL ?? process.env.API_URL }): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  if (!url.startsWith("/")) return null;
  const base = url.startsWith("/media/") ? cleanOrigin(env.media) ?? cleanOrigin(env.api) : siteOrigin;
  return base ? `${base}${url}` : null;
}

export interface SitemapInput {
  origin: string;
  categorySlugs: readonly string[];
  productSlugs: readonly string[];
}

/** Home, listing, categories, products and the static and policy pages, as absolute URLs. */
export function sitemapUrls({ origin, categorySlugs, productSlugs }: SitemapInput): string[] {
  const fixed = ["/", "/products", "/about", "/contact", "/policies/delivery", "/policies/return", "/policies/privacy", "/policies/terms"];
  return [
    ...fixed.map((path) => `${origin}${path}`),
    ...categorySlugs.map((slug) => `${origin}/products?category=${encodeURIComponent(slug)}`),
    ...productSlugs.map((slug) => `${origin}/product/${encodeURIComponent(slug)}`),
  ];
}
