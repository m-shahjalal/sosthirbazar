/**
 * Responsive images. With Cloudflare Image Resizing on (`NEXT_PUBLIC_IMAGE_RESIZING=on`, the same switch as the API's
 * `IMAGE_RESIZING`) a picture is requested at the width the layout needs through `/cdn-cgi/image/...`; with it off the
 * original URL is used as it is, with no srcset (the same file at several widths would only confuse the browser).
 */

export const IMAGE_WIDTHS = [160, 320, 640, 960] as const
export type ImageWidth = (typeof IMAGE_WIDTHS)[number]

/** `sizes` for the layouts the storefront has. Widths are CSS pixels at the breakpoints in globals.css. */
export const IMAGE_SIZES = {
  /** A product card: 2 columns on a phone, 3 on a tablet, 5 on a desktop, 6 when wide. */
  card: "(min-width: 1280px) 200px, (min-width: 1024px) 220px, (min-width: 768px) 30vw, 46vw",
  /** A tiny thumbnail (cart line, order line, search suggestion). */
  thumb: "64px",
  /** A full width hero or banner, never wider than the 1280px container. */
  hero: "(min-width: 1280px) 1280px, 100vw",
  /** One of two or three banners side by side. */
  banner: "(min-width: 1024px) 420px, 100vw",
  /** The main image of a product page. */
  gallery: "(min-width: 1024px) 560px, 100vw",
} as const
export type ImageLayout = keyof typeof IMAGE_SIZES

export const isResizingOn = (value: string | undefined = process.env.NEXT_PUBLIC_IMAGE_RESIZING): boolean => value?.trim().toLowerCase() === "on"

const isTransformable = (url: string) => /^(https?:)?\/\//.test(url) || url.startsWith("/")

/** The URL of the picture at `width` pixels (or the original when resizing is off or the URL is not an http(s) or site path). */
export function imageSrc(url: string, width: number, resizing: boolean = isResizingOn()): string {
  if (!resizing || !isTransformable(url) || url.startsWith("data:")) return url
  return `/cdn-cgi/image/width=${Math.round(width)},quality=80,format=auto/${url.replace(/^\//, "")}`
}

/** `srcset` over the standard widths, or undefined when resizing is off. */
export function imageSrcSet(url: string, resizing: boolean = isResizingOn()): string | undefined {
  if (!resizing || !isTransformable(url)) return undefined
  return IMAGE_WIDTHS.map((width) => `${imageSrc(url, width, true)} ${width}w`).join(", ")
}

export interface ImageAttributes {
  src: string
  srcSet?: string
  sizes?: string
  loading: "lazy" | "eager"
  decoding: "async" | "auto"
  fetchPriority?: "high"
  width?: number
  height?: number
}

/**
 * Attributes for an `<img>`. `priority` is for the one picture that is the largest content on the first screen (the first
 * hero slide): it loads eagerly with high priority. Every other picture is lazy. Pass the real `width` and `height`
 * (the picture's own, or its aspect ratio box) so the layout does not shift.
 */
export function imageAttributes(
  url: string,
  options: { layout: ImageLayout; priority?: boolean; width?: number; height?: number; resizing?: boolean },
): ImageAttributes {
  const resizing = options.resizing ?? isResizingOn()
  const srcSet = imageSrcSet(url, resizing)
  const fallbackWidth = IMAGE_WIDTHS[2]
  return {
    src: imageSrc(url, fallbackWidth, resizing),
    ...(srcSet ? { srcSet, sizes: IMAGE_SIZES[options.layout] } : {}),
    loading: options.priority ? "eager" : "lazy",
    decoding: options.priority ? "auto" : "async",
    ...(options.priority ? { fetchPriority: "high" as const } : {}),
    ...(options.width ? { width: options.width } : {}),
    ...(options.height ? { height: options.height } : {}),
  }
}
