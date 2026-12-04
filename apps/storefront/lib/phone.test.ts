import { describe, expect, it } from "vitest";

import { isBdMobile, normalizeBdMobile, phoneProblem } from "./phone";

describe("normalizeBdMobile", () => {
  it("accepts every form the API accepts", () => {
    for (const input of ["01712345678", "+8801712345678", "8801712345678", "০১৭১২৩৪৫৬৭৮", "017-1234 5678", "(017) 12345678", "+৮৮০১৭১২৩৪৫৬৭৮"]) {
      expect(normalizeBdMobile(input)).toBe("01712345678");
    }
  });
  it("rejects what the API rejects", () => {
    for (const input of ["", "1712345678", "01212345678", "0171234567", "017123456789", "+88017123456", "abc", "01712345678x", "++8801712345678"]) {
      expect(isBdMobile(input)).toBe(false);
    }
  });
  it("accepts operator prefixes 013 to 019 only", () => {
    expect(isBdMobile("01312345678")).toBe(true);
    expect(isBdMobile("01912345678")).toBe(true);
    expect(isBdMobile("01112345678")).toBe(false);
  });
});

describe("phoneProblem", () => {
  it("tells empty from wrong", () => {
    expect(phoneProblem("  ")).toBe("required");
    expect(phoneProblem("0171")).toBe("invalid");
    expect(phoneProblem("01712345678")).toBeNull();
  });
});
