/** Share links. The page URL and text are always encoded, so a product name cannot change the link. */
export const facebookShareUrl = (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
export const whatsappShareUrl = (url: string, text: string) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`.trim())}`;
