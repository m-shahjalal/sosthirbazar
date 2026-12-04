import { describe, expect, it } from "vitest";
import { variantTitleOf } from "./storefront-api";

const line = { variantTitleBn: "২৫ কেজি", variantTitleEn: "25 kg", unitLabelBn: "২৫ কেজি", unitLabelEn: "25 kg" };

describe("variantTitleOf", () => {
  it("drops a title that repeats the unit label", () => {
    expect(variantTitleOf(line, "bn")).toBe("");
    expect(variantTitleOf(line, "en")).toBe("");
  });
  it("keeps a title that says more than the unit", () => {
    expect(variantTitleOf({ ...line, variantTitleBn: "লাল" }, "bn")).toBe("লাল");
  });
  it("is empty for a product without options", () => {
    expect(variantTitleOf({ ...line, variantTitleBn: "" }, "bn")).toBe("");
  });
});
