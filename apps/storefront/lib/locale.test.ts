import { describe, expect, it } from "vitest";

import { resolveLang } from "./locale";

describe("resolveLang", () => {
  it("forces Bangla while the language switch is off", () => {
    expect(resolveLang("en", false)).toBe("bn");
    expect(resolveLang("bn", false)).toBe("bn");
    expect(resolveLang(undefined, false)).toBe("bn");
  });
  it("honours the cookie when the switch is on", () => {
    expect(resolveLang("en", true)).toBe("en");
    expect(resolveLang("bn", true)).toBe("bn");
    expect(resolveLang("fr", true)).toBe("bn");
  });
});
