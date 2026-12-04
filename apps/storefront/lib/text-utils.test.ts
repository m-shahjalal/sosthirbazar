import { describe, expect, it } from "vitest";

import { fill, localDigits, telHref, whatsappHref } from "./text-utils";

describe("telHref", () => {
  it("keeps digits and a leading plus, in any digit script", () => {
    expect(telHref("01700-000000")).toBe("tel:01700000000");
    expect(telHref("+880 1700 000000")).toBe("tel:+8801700000000");
    expect(telHref("০১৭০০-০০০০০০")).toBe("tel:01700000000");
  });
});

describe("whatsappHref", () => {
  it("adds the country code to a local number and reads Bangla digits", () => {
    expect(whatsappHref("01700-000000")).toBe("https://wa.me/8801700000000");
    expect(whatsappHref("+880 1700 000000")).toBe("https://wa.me/8801700000000");
    expect(whatsappHref("০১৭০০-০০০০০০")).toBe("https://wa.me/8801700000000");
    expect(whatsappHref("")).toBe("");
  });
});

describe("text helpers", () => {
  it("fills placeholders and localizes digits", () => {
    expect(fill("{a} and {b}", { a: 1, b: "x" })).toBe("1 and x");
    expect(localDigits("0170", "bn")).toBe("০১৭০");
    expect(localDigits("0170", "en")).toBe("0170");
  });
});
