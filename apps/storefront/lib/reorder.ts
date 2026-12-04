import {
  type CartLine,
  fetchStorefrontCatalog,
  fetchStorefrontProductBySlug,
  type OrderDetailResponse,
  type StorefrontProductDetail,
} from "./storefront-api";

type OrderItem = OrderDetailResponse["items"][number];

export interface ReorderPlan {
  /** What can be ordered again, at today's price and stock. */
  lines: Array<{ line: CartLine; quantity: number }>;
  /** Names of the items that are gone, out of stock or no longer sold. */
  unavailable: string[];
}

/**
 * Matches an old order's items to the live catalog. An item is kept when its variant is still sold and in stock; the
 * quantity is cut to what is on hand. `products` maps a product id to its live detail (missing or null: not sold).
 */
export function planReorder(items: readonly OrderItem[], products: ReadonlyMap<string, StorefrontProductDetail | null>): ReorderPlan {
  const plan: ReorderPlan = { lines: [], unavailable: [] };
  for (const item of items) {
    const product = products.get(item.productId);
    const variant = product?.variants.find((candidate) => candidate.id === item.variantId);
    const quantity = variant ? (variant.continueSelling ? item.quantity : Math.min(item.quantity, variant.stockQuantity)) : 0;
    if (!product || !variant?.inStock || quantity < 1) {
      plan.unavailable.push(item.variantTitle ? `${item.productName} (${item.variantTitle})` : item.productName);
      continue;
    }
    plan.lines.push({
      quantity,
      line: {
        variantId: variant.id,
        productId: product.productId,
        slug: product.slug,
        name: product.name,
        variantTitleBn: variant.titleBn,
        variantTitleEn: variant.titleEn,
        unitLabelBn: variant.unitLabelBn,
        unitLabelEn: variant.unitLabelEn,
        price: variant.price,
        primaryImage: variant.imageUrl ?? product.primaryImage,
        approximateWeight: variant.approximateWeight,
        maxQuantity: variant.continueSelling ? null : variant.stockQuantity,
      },
    });
  }
  return plan;
}

/** Reads the live product behind each item (catalog gives the slug, the product page the variants). Null when the catalog cannot be read. */
export async function loadReorderPlan(items: readonly OrderItem[]): Promise<ReorderPlan | null> {
  const catalog = await fetchStorefrontCatalog();
  if (!catalog) return null;
  const slugs = new Map(catalog.products.map((product) => [product.productId, product.slug]));
  const ids = [...new Set(items.map((item) => item.productId))];
  const details = await Promise.all(
    ids.map(async (id) => {
      const slug = slugs.get(id);
      return [id, slug ? ((await fetchStorefrontProductBySlug(slug))?.product ?? null) : null] as const;
    }),
  );
  return planReorder(items, new Map(details));
}

const NOTICE_KEY = "bagdad-reorder-unavailable";

/** The cart page shows these once, after "order again" left some items behind. */
export function saveReorderNotice(names: readonly string[]): void {
  try {
    window.sessionStorage.setItem(NOTICE_KEY, JSON.stringify(names));
  } catch {
    // The notice is a courtesy; the cart is already filled.
  }
}

export function takeReorderNotice(): string[] {
  try {
    const raw = window.sessionStorage.getItem(NOTICE_KEY);
    window.sessionStorage.removeItem(NOTICE_KEY);
    const names: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(names) ? names.filter((name): name is string => typeof name === "string") : [];
  } catch {
    return [];
  }
}
