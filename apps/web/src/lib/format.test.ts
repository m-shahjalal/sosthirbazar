import { describe, expect, it } from "vitest"

import { banglaDayPeriods, addressText, cityName, formatPhoneDigits, localizeDigits } from "./format"

describe("banglaDayPeriods", () => {
  it("replaces AM and PM with Bangla words in Bangla only", () => {
    expect(banglaDayPeriods("৪ ডিসে, ২০২৬, ৩:৫২ PM", "bn")).toBe("৪ ডিসে, ২০২৬, ৩:৫২ অপরাহ্ণ")
    expect(banglaDayPeriods("৯:০৫ AM", "bn")).toBe("৯:০৫ পূর্বাহ্ণ")
    expect(banglaDayPeriods("3:52 PM", "en")).toBe("3:52 PM")
  })
})

describe("phone and city", () => {
  it("formats stored and typed numbers the same way", () => {
    expect(formatPhoneDigits("+8801712345678")).toBe("01712-345678")
    expect(formatPhoneDigits("01712345678")).toBe("01712-345678")
    expect(formatPhoneDigits("12345")).toBe("12345")
    expect(localizeDigits(formatPhoneDigits("+8801712345678"), "bn")).toBe("০১৭১২-৩৪৫৬৭৮")
  })
  it("shows known cities in Bangla on the Bangla UI", () => {
    expect(cityName("Dhaka", "bn")).toBe("ঢাকা")
    expect(cityName("Dhaka", "en")).toBe("Dhaka")
    expect(cityName("Somewhere", "bn")).toBe("Somewhere")
  })
})

describe("addressText", () => {
  it("turns a trailing English city into Bangla", () => {
    expect(addressText("বাসা ৫, উত্তরা, Dhaka", "bn")).toBe("বাসা ৫, উত্তরা, ঢাকা")
    expect(addressText("House 5, Uttara, Dhaka", "en")).toBe("House 5, Uttara, Dhaka")
  })
})
