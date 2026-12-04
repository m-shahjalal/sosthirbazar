/** Share links. The page URL and text are always encoded, so a product name cannot change the link. */
export const facebookShareUrl = (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
export const whatsappShareUrl = (url: string, text: string) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`.trim())}`;

/** True when the browser can open the system share sheet (`navigator.share`), as phones do; desktop browsers mostly cannot. */
export const canNativeShare = (nav: { share?: unknown } | undefined) => typeof nav?.share === "function";
