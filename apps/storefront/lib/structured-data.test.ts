import { describe, expect, it } from "vitest";

import { breadcrumbJsonLd, jsonLd, productJsonLd, siteJsonLd } from "./structured-data";
import type { StorefrontProductDetail } from "./storefront-api";

const variant = (id: string, price: number, inStock = true) => ({ id, sku: `SKU-${id}`, price, inStock });
const product = (variants: ReturnType<typeof variant>[], over: Record<string, unknown> = {}) =>
  ({
    productId: "p1",
    slug: "deshi tomato",
    name: "Tomato",
    shortDescription: "Fresh",
    description: null,
    priceFrom: 50,
    inStock: true,
    primaryImage: null,
    images: [{ url: "/a.webp" }, { url: "https://cdn.test/b.webp" }],
    variants,
    ...over,
  }) as unknown as StorefrontProductDetail;
const origin = "https://shop.test";
// biome-ignore lint/suspicious/noExplicitAny: test reads nested JSON-LD fields
type Ld = Record<string, any>;

describe("jsonLd", () => {
  it("escapes < so a value cannot close the script tag", () => {
    const out = jsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});

describe("productJsonLd", () => {
  it("describes a one-variant product with a single Offer", () => {
    const ld = productJsonLd({ product: product([variant("v1", 80)]), brand: "Shop", origin }) as Ld;
    expect(ld).toMatchObject({ "@context": "https://schema.org", "@type": "Product", name: "Tomato", description: "Fresh", sku: "SKU-v1", brand: { "@type": "Brand", name: "Shop" } });
    expect(ld.image).toEqual(["https://shop.test/a.webp", "https://cdn.test/b.webp"]);
    expect(ld.offers).toEqual({
      "@type": "Offer",
      priceCurrency: "BDT",
      itemCondition: "https://schema.org/NewCondition",
      url: "https://shop.test/product/deshi%20tomato",
      price: 80,
      availability: "https://schema.org/InStock",
      sku: "SKU-v1",
    });
  });

  it("uses an AggregateOffer with low and high price for several variants", () => {
    const ld = productJsonLd({ product: product([variant("v1", 80, false), variant("v2", 120, false)]), brand: "Shop", origin }) as Ld;
    expect(ld.sku).toBeUndefined();
    expect(ld.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: 80, highPrice: 120, offerCount: 2, priceCurrency: "BDT", availability: "https://schema.org/OutOfStock" });
  });

  it("is InStock for the aggregate when any variant is, and leaves out what is unknown", () => {
    const ld = productJsonLd({ product: product([variant("v1", 80, false), variant("v2", 90)], { images: [], shortDescription: null }), brand: "Shop", origin: null }) as Ld;
    expect(ld.offers.availability).toBe("https://schema.org/InStock");
    expect(ld.offers.url).toBeUndefined();
    expect(ld.image).toBeUndefined();
    expect(ld.description).toBeUndefined();
  });
});

describe("breadcrumbJsonLd", () => {
  it("numbers the crumbs from 1 and makes links absolute", () => {
    expect(breadcrumbJsonLd([{ name: "Home", href: "/" }, { name: "Rice" }], origin)).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://shop.test/" },
        { "@type": "ListItem", position: 2, name: "Rice" },
      ],
    });
  });
});

describe("siteJsonLd", () => {
  it("gives Organization and WebSite with a search action", () => {
    const [org, site] = siteJsonLd({ name: "Shop", origin, logo: "https://shop.test/logo.png", phone: "017", email: "" }) as Ld[];
    expect(org).toMatchObject({ "@type": "Organization", name: "Shop", url: origin, telephone: "017" });
    expect(org.email).toBeUndefined();
    expect(site.potentialAction).toEqual({
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: "https://shop.test/products?q={search_term_string}" },
      "query-input": "required name=search_term_string",
    });
  });

  it("is omitted without an origin", () => {
    expect(siteJsonLd({ name: "Shop", origin: null, logo: null, phone: "", email: "" })).toBeNull();
  });
});
