import { describe, expect, it } from "vitest"

import { IMAGE_SIZES, IMAGE_WIDTHS, imageAttributes, imageSrc, imageSrcSet, isResizingOn } from "./image"

describe("image helpers", () => {
  it("reads the switch", () => {
    expect(isResizingOn("on")).toBe(true)
    expect(isResizingOn(" ON ")).toBe(true)
    expect(isResizingOn("off")).toBe(false)
    expect(isResizingOn(undefined)).toBe(false)
  })

  it("returns the original URL and no srcset when resizing is off", () => {
    expect(imageSrc("https://api.test/media/a.jpg", 320, false)).toBe("https://api.test/media/a.jpg")
    expect(imageSrcSet("https://api.test/media/a.jpg", false)).toBeUndefined()
  })

  it("builds a width per breakpoint when resizing is on", () => {
    expect(IMAGE_WIDTHS).toEqual([160, 320, 640, 960])
    const set = imageSrcSet("https://api.test/media/a.jpg", true) ?? ""
    expect(set.split(", ")).toEqual([
      "/cdn-cgi/image/width=160,quality=80,format=auto/https://api.test/media/a.jpg 160w",
      "/cdn-cgi/image/width=320,quality=80,format=auto/https://api.test/media/a.jpg 320w",
      "/cdn-cgi/image/width=640,quality=80,format=auto/https://api.test/media/a.jpg 640w",
      "/cdn-cgi/image/width=960,quality=80,format=auto/https://api.test/media/a.jpg 960w",
    ])
    expect(imageSrc("/logo.png", 160, true)).toBe("/cdn-cgi/image/width=160,quality=80,format=auto/logo.png")
  })

  it("never rewrites a data URL", () => {
    expect(imageSrc("data:image/png;base64,AAAA", 320, true)).toBe("data:image/png;base64,AAAA")
    expect(imageSrcSet("data:image/png;base64,AAAA", true)).toBeUndefined()
  })

  it("is lazy by default and eager with high priority for the first hero", () => {
    const lazy = imageAttributes("https://api.test/media/a.jpg", { layout: "card", resizing: false })
    expect(lazy).toMatchObject({ loading: "lazy", decoding: "async", src: "https://api.test/media/a.jpg" })
    expect(lazy.fetchPriority).toBeUndefined()
    expect(lazy.srcSet).toBeUndefined()
    const hero = imageAttributes("https://api.test/media/a.jpg", { layout: "hero", priority: true, width: 1280, height: 480, resizing: true })
    expect(hero).toMatchObject({ loading: "eager", fetchPriority: "high", width: 1280, height: 480, sizes: IMAGE_SIZES.hero })
    expect(hero.srcSet).toContain("960w")
  })
})
