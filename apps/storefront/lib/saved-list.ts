/** Pure helpers of the wishlist and recently viewed lists: ordered lists of product slugs, newest first. */

export const WISHLIST_MAX = 60;
export const RECENT_MAX = 12;

/** Reads a stored value: a JSON array of slugs. Anything else is an empty list. */
export function parseSaved(raw: string | null, max: number): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0 && item.length <= 200))].slice(0, max);
  } catch {
    return [];
  }
}

/** Adds the slug at the front, or removes it when it is already there. */
export function toggleSaved(list: readonly string[], slug: string, max: number): string[] {
  return list.includes(slug) ? list.filter((item) => item !== slug) : [slug, ...list].slice(0, max);
}

/** Moves (or puts) the slug at the front. */
export function pushRecent(list: readonly string[], slug: string, max: number): string[] {
  return [slug, ...list.filter((item) => item !== slug)].slice(0, max);
}

/** Cards in the order of `slugs`; slugs without a card (unpublished since) are skipped. */
export function orderBySlugs<T extends { slug: string }>(cards: readonly T[], slugs: readonly string[]): T[] {
  const bySlug = new Map(cards.map((card) => [card.slug, card]));
  return slugs.flatMap((slug) => {
    const card = bySlug.get(slug);
    return card ? [card] : [];
  });
}
