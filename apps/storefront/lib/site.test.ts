import { describe, expect, it } from "vitest";

import { absoluteImageUrl, cleanOrigin, resolveSiteOrigin, sitemapUrls } from "./site";

describe("site origin", () => {
  it("prefers the configured origin and drops path and trailing slash", () => {
    expect(resolveSiteOrigin("https://shop.example/", "localhost:3001", null)).toBe("https://shop.example");
    expect(cleanOrigin("https://shop.example/a/b")).toBe("https://shop.example");
  });
  it("falls back to the request host", () => {
    expect(resolveSiteOrigin(undefined, "localhost:3001", null)).toBe("http://localhost:3001");
    expect(resolveSiteOrigin(undefined, "shop.example", null)).toBe("https://shop.example");
    expect(resolveSiteOrigin(undefined, "shop.example", "http")).toBe("http://shop.example");
  });
  it("is null with neither, and ignores a bad configured value", () => {
    expect(resolveSiteOrigin(undefined, null, null)).toBeNull();
    expect(resolveSiteOrigin("not a url", "shop.example", null)).toBe("https://shop.example");
    expect(cleanOrigin("ftp://x.example")).toBeNull();
  });
});

describe("absoluteImageUrl", () => {
  const origin = "https://shop.example";
  it("keeps absolute URLs", () => {
    expect(absoluteImageUrl("https://cdn.example/a.webp", origin, {})).toBe("https://cdn.example/a.webp");
  });
  it("puts uploaded media on the media origin, then the API origin", () => {
    expect(absoluteImageUrl("/media/a.webp", origin, { media: "https://media.example", api: "https://api.example" })).toBe("https://media.example/media/a.webp");
    expect(absoluteImageUrl("/media/a.webp", origin, { api: "https://api.example/" })).toBe("https://api.example/media/a.webp");
  });
  it("never guesses a host", () => {
    expect(absoluteImageUrl("/media/a.webp", origin, {})).toBeNull();
    expect(absoluteImageUrl(null, origin, {})).toBeNull();
  });
  it("puts site paths on the site origin", () => {
    expect(absoluteImageUrl("/hero.png", origin, {})).toBe("https://shop.example/hero.png");
    expect(absoluteImageUrl("/hero.png", null, {})).toBeNull();
  });
});

describe("sitemapUrls", () => {
  it("lists pages, categories and products on the origin", () => {
    const urls = sitemapUrls({ origin: "https://shop.example", categorySlugs: ["rice"], productSlugs: ["miniket rice"] });
    expect(urls).toContain("https://shop.example/");
    expect(urls).toContain("https://shop.example/policies/privacy");
    expect(urls).toContain("https://shop.example/policies/terms");
    expect(urls).toContain("https://shop.example/products?category=rice");
    expect(urls).toContain("https://shop.example/product/miniket%20rice");
    expect(urls.some((url) => url.includes("localhost"))).toBe(false);
  });
});
