import { describe, expect, it } from "vitest";

import { canNativeShare, facebookShareUrl, whatsappShareUrl } from "./share";

describe("share urls", () => {
  it("encodes the page url for Facebook", () => {
    expect(facebookShareUrl("https://shop.test/product/a?x=1&y=2")).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fshop.test%2Fproduct%2Fa%3Fx%3D1%26y%3D2");
  });
  it("puts text and url in one WhatsApp message", () => {
    expect(whatsappShareUrl("https://shop.test/p", "Rice & dal")).toBe("https://wa.me/?text=Rice%20%26%20dal%20https%3A%2F%2Fshop.test%2Fp");
    expect(whatsappShareUrl("https://shop.test/p", "")).toBe("https://wa.me/?text=https%3A%2F%2Fshop.test%2Fp");
  });
});

describe("canNativeShare", () => {
  it("is true only when navigator.share is a function", () => {
    expect(canNativeShare({ share: () => Promise.resolve() })).toBe(true);
    expect(canNativeShare({})).toBe(false);
    expect(canNativeShare(undefined)).toBe(false);
  });
});
