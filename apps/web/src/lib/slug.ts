/** URL slug that keeps Bangla and other scripts: "তাজা সবজি ও ফল" becomes "তাজা-সবজি-ও-ফল". */
export function slugify(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
}
