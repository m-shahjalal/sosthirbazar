import type { MetadataRoute } from "next";
import { getSiteOrigin } from "@/lib/site";

/** Everything public is open; the cart, checkout, account and order pages are private to the visitor and stay out of search. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await getSiteOrigin();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/cart", "/checkout", "/account", "/login", "/orders/", "/track", "/wishlist", "/api/"] },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
