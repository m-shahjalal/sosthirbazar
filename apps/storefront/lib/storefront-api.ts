export interface StorefrontCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  coverImage: string | null;
  sortOrder: number;
}

export interface DeliveryZone {
  id: string;
  name: string;
  city: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  estimatedMinutes: number;
}

export interface StorefrontProduct {
  id: string;
  productId: string;
  slug: string;
  name: string;
  shortDescription: string | null;
  description: string | null;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  /** The lowest price among the product's live variants. */
  priceFrom: number;
  /** Compare-at price of the default variant, when it is higher than its price. */
  compareAtPrice: number | null;
  currency: string;
  /** The variant a card adds to the cart when the product has no choices. */
  defaultVariantId: string;
  defaultUnitLabelBn: string;
  defaultUnitLabelEn: string;
  hasVariants: boolean;
  inStock: boolean;
  isOrganic: boolean;
  isFeatured: boolean;
  primaryImage: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
}

export interface StorefrontOption {
  id: string;
  nameBn: string;
  nameEn: string;
  values: Array<{ id: string; labelBn: string; labelEn: string }>;
}

export interface StorefrontVariant {
  id: string;
  sku: string;
  titleBn: string;
  titleEn: string;
  price: number;
  compareAtPrice: number | null;
  unitLabelBn: string;
  unitLabelEn: string;
  inStock: boolean;
  approximateWeight: boolean;
  continueSelling: boolean;
  /** Units on hand, never negative. */
  stockQuantity: number;
  imageId: string | null;
  imageUrl: string | null;
  optionValues: Array<{ optionId: string; valueId: string }>;
}

export interface StorefrontProductDetail extends StorefrontProduct {
  images: Array<{
    id: string;
    url: string;
    altText: string | null;
    isPrimary: boolean;
  }>;
  options: StorefrontOption[];
  variants: StorefrontVariant[];
  attributes: Array<{ id: string; nameBn: string; nameEn: string; valueId: string; labelBn: string; labelEn: string }>;
  seoKeywords: string | null;
  canonicalUrl: string | null;
}

export interface FilterFacet {
  id: string;
  nameBn: string;
  nameEn: string;
  values: Array<{ id: string; labelBn: string; labelEn: string; count: number }>;
}

export interface CatalogResponse {
  categories: StorefrontCategory[];
  deliveryZones: DeliveryZone[];
  products: StorefrontProduct[];
  facets: { attributes: FilterFacet[] };
}

/** What the cart keeps for one variant: enough to draw the line and to place the order. */
export interface CartLine {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  variantTitleBn: string;
  variantTitleEn: string;
  unitLabelBn: string;
  unitLabelEn: string;
  price: number;
  primaryImage: string | null;
  approximateWeight: boolean;
  /** Units that can be ordered; null when the variant continues selling past zero. */
  maxQuantity: number | null;
}

/** A method the customer can pay with. Names and instructions come in both languages. */
export interface PaymentMethodOption {
  code: string;
  kind: "cod" | "manual";
  nameBn: string;
  nameEn: string;
  merchantNumber: string | null;
  accountType: "personal" | "agent" | "merchant" | null;
  instructionsBn: string | null;
  instructionsEn: string | null;
  feeType: "none" | "fixed" | "percent";
  /** Taka for fixed, a decimal percent for percent. */
  feeValue: number;
}

export interface OrderDetailResponse {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string | null;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  currency: string;
  subtotalAmount: number;
  deliveryFee: number;
  discountAmount: number;
  discountCode: string | null;
  paymentFee: number;
  paymentMethodNameBn: string | null;
  paymentMethodNameEn: string | null;
  paymentMerchantNumber: string | null;
  totalAmount: number;
  placedAt: string;
  items: Array<{
    id: string;
    variantId: string;
    productId: string;
    productName: string;
    variantTitle: string | null;
    unitLabel: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
}

export function getApiBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    process.env.API_URL ??
    "http://localhost:4000"
  );
}

export function formatBdt(amount: number, lang: "bn" | "en" = "bn"): string {
  // Whole takas show no decimals; a fee like 1.5% always shows both paisa digits (৳৩.৯০, not ৳৩.৯).
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `৳${amount.toLocaleString(lang === "bn" ? "bn-BD" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;
}

/**
 * The label of a cart line's variant in the shop language, "" for a product without options. A title that only repeats
 * the unit label (a "5 kg" option on a 5 kg pack) adds nothing next to it, so it is dropped.
 */
export const variantTitleOf = (
  line: Pick<CartLine, "variantTitleBn" | "variantTitleEn" | "unitLabelBn" | "unitLabelEn">,
  lang: "bn" | "en"
) => {
  const title = lang === "bn" ? line.variantTitleBn : line.variantTitleEn;
  const unit = lang === "bn" ? line.unitLabelBn : line.unitLabelEn;
  return title.trim() === unit.trim() ? "" : title;
};

export function getDiscountPercent(
  price: number,
  compareAtPrice: number | null
): number | null {
  if (!compareAtPrice || compareAtPrice <= price) return null;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

export function resolveMediaUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/media/")) return `${getApiBaseUrl()}${url}`;
  return url;
}

/** `attr` is a list of "attributeId:valueId" pairs: values of one attribute match any, attributes match all. */
export async function fetchStorefrontCatalog(attr: string[] = []): Promise<CatalogResponse | null> {
  try {
    const query = attr.length > 0 ? `?attr=${encodeURIComponent(attr.join(","))}` : "";
    const res = await fetch(`${getApiBaseUrl()}/storefront/catalog${query}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as CatalogResponse;
  } catch {
    return null;
  }
}

export interface ProductListResponse {
  products: StorefrontProduct[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** One page of the listing for a category (with descendants) and/or a search, sorted and paginated by the API. */
export async function fetchProductList(params: {
  category?: string;
  q?: string;
  sort?: string;
  deals?: boolean;
  /** Home collection slug. */
  collection?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  inStock?: boolean;
  /** Only these product slugs (wishlist, recently viewed). */
  slugs?: string[];
  page?: number;
  pageSize?: number;
}): Promise<ProductListResponse | null> {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.q) query.set("q", params.q);
  if (params.sort && params.sort !== "featured") query.set("sort", params.sort);
  if (params.deals) query.set("deals", "true");
  if (params.collection) query.set("collection", params.collection);
  if (params.priceMin != null) query.set("price_min", String(params.priceMin));
  if (params.priceMax != null) query.set("price_max", String(params.priceMax));
  if (params.inStock) query.set("in_stock", "1");
  if (params.slugs) query.set("slugs", params.slugs.join(","));
  query.set("page", String(params.page ?? 1));
  query.set("pageSize", String(params.pageSize ?? 24));
  return fetchJson<ProductListResponse>(`/storefront/products?${query.toString()}`);
}

export async function fetchStorefrontProductBySlug(slug: string): Promise<{
  product: StorefrontProductDetail;
  relatedProducts: StorefrontProduct[];
} | null> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/storefront/products/${encodeURIComponent(slug)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return null;
    return (await res.json()) as {
      product: StorefrontProductDetail;
      relatedProducts: StorefrontProduct[];
    };
  } catch {
    return null;
  }
}

export interface PromoValidation {
  valid: boolean;
  code: string;
  name?: string;
  type?: string;
  /** Why a refused code was refused (stable, see the API's validate route). */
  reason?: string;
  /** The minimum subtotal, set with the MIN_ORDER_NOT_MET reason. */
  minOrderAmount?: number;
  discountAmount: number;
  freeDelivery: boolean;
  message: string;
}

/** Checks a promo code against the cart subtotal (taka). The server re-checks it when the order is placed. */
export async function validatePromoCode(
  code: string,
  subtotal: number
): Promise<PromoValidation | null> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/storefront/discounts/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, subtotal }),
    });
    if (!res.ok) return null;
    return (await res.json()) as PromoValidation;
  } catch {
    return null;
  }
}

/** An order is only shown to whoever knows the phone number it was placed with. */
export async function fetchOrderByNumber(
  orderNumber: string,
  phone: string,
  visitorIp?: string
): Promise<OrderDetailResponse | null> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/storefront/orders/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(phone)}`,
      { cache: "no-store", headers: visitorIp ? { "cf-connecting-ip": visitorIp } : undefined }
    );
    if (!res.ok) return null;
    return (await res.json()) as OrderDetailResponse;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ Navigation */

export interface BilingualText {
  bn: string;
  en: string | null;
}

export interface NavMenuItem {
  id: string;
  label: BilingualText;
  badge: BilingualText | null;
  href: string;
  linkType: "collection" | "category" | "product" | "page" | "url";
  showInBottomNav: boolean;
  children: NavMenuItem[];
}

export interface NavCategory {
  id: string;
  slug: string;
  path: string;
  name: BilingualText;
  imageUrl: string | null;
  showInMenu: boolean;
  sortOrder: number;
  productCount: number;
  children: NavCategory[];
}

export interface NavData {
  main: NavMenuItem[];
  footer: NavMenuItem[];
  categories: NavCategory[];
}

export const EMPTY_NAV: NavData = { main: [], footer: [], categories: [] };

/** The text in the shop language; English falls back to Bangla when the admin left it empty. */
export function localText(text: BilingualText, lang: "bn" | "en"): string {
  return lang === "en" && text.en?.trim() ? text.en : text.bn;
}

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Both menus and the category tree, in both languages, so a language switch needs no new request. Empty on failure. */
export async function fetchNavigation(): Promise<NavData> {
  const [main, footer, tree] = await Promise.all([
    fetchJson<{ items: NavMenuItem[] }>("/storefront/menus/main"),
    fetchJson<{ items: NavMenuItem[] }>("/storefront/menus/footer"),
    fetchJson<{ nodes: NavCategory[] }>("/storefront/categories/tree?depth=3&menuOnly=true"),
  ]);
  return { main: main?.items ?? [], footer: footer?.items ?? [], categories: tree?.nodes ?? [] };
}

export type TrackResult =
  | { kind: "found"; orderNumber: string }
  | { kind: "not-found" }
  | { kind: "rate-limited" }
  | { kind: "network" };

/** Checks an order number and phone from the browser (so the rate limit sees the visitor). Every failure but 429 is one answer. */
export async function lookupOrder(orderNumber: string, phone: string): Promise<TrackResult> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/storefront/orders/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(phone)}`,
      { cache: "no-store" },
    );
    if (res.status === 429) return { kind: "rate-limited" };
    if (!res.ok) return res.status >= 500 ? { kind: "network" } : { kind: "not-found" };
    const body = (await res.json()) as OrderDetailResponse;
    return { kind: "found", orderNumber: body.orderNumber };
  } catch {
    return { kind: "network" };
  }
}

/* ------------------------------------------------------------------ Settings */

/** Public settings as /storefront/settings returns them. Every text may be empty. */
export interface StorefrontSettingsResponse {
  homepage: Partial<Record<"announcementText" | "heroBadge" | "heroTitle" | "heroSubtitle" | "freeDeliveryText", string>>;
  store: { name: string; hotline: string; email: string; address: string; city: string; country: string };
  paymentMethods?: PaymentMethodOption[];
  /** Customers can sign in with an SMS code. */
  customerLogin?: boolean;
  tracking: {
    metaPixelId: string;
    metaEnabled: boolean;
    trackPageView: boolean;
    trackViewContent: boolean;
    trackAddToCart: boolean;
    trackInitiateCheckout: boolean;
    trackPurchase: boolean;
    trackSearch?: boolean;
    trackAddPaymentInfo?: boolean;
    trackAddToWishlist?: boolean;
    trackCompleteRegistration?: boolean;
    googleAnalyticsId: string;
    gtmContainerId: string;
    tiktokPixelId: string;
    requireConsent: boolean;
  };
}

export type UspIcon = "truck" | "shield" | "leaf" | "gift" | "refresh" | "headset" | "clock" | "tag" | "heart" | "star" | "card" | "phone";

export interface HomeSections {
  usp: { enabled: boolean; items: { icon: UspIcon; title: BilingualText; text: BilingualText }[] };
  banners: { image: string; alt: BilingualText; href: string }[];
  slides: { image: string; alt: BilingualText; badge: BilingualText; title: BilingualText; subtitle: BilingualText; ctaLabel: BilingualText; ctaHref: string }[];
}

/** /storefront/home-config: what the admin Storefront page controls. */
export interface HomeConfig {
  hero: {
    announcementEnabled: boolean;
    announcementText: string;
    announcementHref: string;
    heroBadge: string;
    heroTitle: string;
    heroSubtitle: string;
    heroCtaLabel: string;
    heroCtaHref: string;
    images: { url: string; alt: string }[];
  };
  /** The header navigation the admin picked (up to 5 categories), in order. `path` is the /c/ link target. */
  nav: { id: string; name: string; nameEn: string | null; slug: string; parentId: string | null; path: string }[];
  info: { hotline: string; whatsapp: string; email: string; address: string; about: string; mission: string; vision: string; social: { platform: string; url: string }[] };
  seo: { siteTitle: string; metaDescription: string; ogImageUrl: string; keywords: string };
  /** USP bar, promo banners and hero slides from the admin builder. */
  sections: HomeSections;
  collections: { id: string; slug: string; title: BilingualText; description?: { bn: string | null; en: string | null }; type: string; productIds: string[] }[];
}

export const EMPTY_HOME: HomeConfig = {
  hero: { announcementEnabled: true, announcementText: "", announcementHref: "", heroBadge: "", heroTitle: "", heroSubtitle: "", heroCtaLabel: "", heroCtaHref: "", images: [] },
  nav: [],
  info: { hotline: "", whatsapp: "", email: "", address: "", about: "", mission: "", vision: "", social: [] },
  seo: { siteTitle: "", metaDescription: "", ogImageUrl: "", keywords: "" },
  sections: { usp: { enabled: true, items: [] }, banners: [], slides: [] },
  collections: [],
};

/** What the pages render: the admin's text, or the built-in default where a field is empty. */
export interface StoreSettings {
  home: HomeConfig;
  storeName: string;
  announcementText: string;
  heroBadge: string;
  /** Empty means "use the built-in two-tone headline". */
  heroTitle: string;
  heroSubtitle: string;
  hotline: string;
  freeDeliveryText: string;
  metaPixelId: string;
  trackPageView: boolean;
  trackViewContent: boolean;
  trackAddToCart: boolean;
  trackInitiateCheckout: boolean;
  trackPurchase: boolean;
  trackSearch: boolean;
  trackAddPaymentInfo: boolean;
  trackAddToWishlist: boolean;
  trackCompleteRegistration: boolean;
  googleAnalyticsId: string;
  gtmContainerId: string;
  tiktokPixelId: string;
  /** Ask the visitor before any third-party tracker runs. */
  requireConsent: boolean;
  /** Show sign in and My orders. Off until the API has an SMS provider. */
  customerLogin: boolean;
}

export const DEFAULT_STORE_NAME = "স্বস্তির বাজার";

export const DEFAULT_SETTINGS: StoreSettings = {
  home: EMPTY_HOME,
  storeName: DEFAULT_STORE_NAME,
  announcementText: "১,০০০ টাকার উপরে অর্ডারে ফ্রি হোম ডেলিভারি! • ঢাকায় মাত্র ৬০ মিনিটে ডেলিভারি",
  heroBadge: "১০০% বাছাইকৃত তাজা ও খাঁটি বাজার",
  heroTitle: "",
  heroSubtitle:
    "স্বস্তির বাজার-এ পাচ্ছেন বাছাইকৃত তাজা সবজি, দেশি মিনিকেট ও চিনিগুঁড়া চাল, খাঁটি দুধ-ডিম, মাছ-মাংস এবং নিত্যপ্রয়োজনীয় সব গ্রোসারি পণ্য সাশ্রয়ী মূল্যে।",
  hotline: "০৯৬১২-০০০০০০",
  freeDeliveryText: "১,০০০৳+ অর্ডারে ফ্রি ডেলিভারি সুবিধা",
  metaPixelId: "",
  trackPageView: true,
  trackViewContent: false,
  trackAddToCart: false,
  trackInitiateCheckout: false,
  trackPurchase: false,
  trackSearch: false,
  trackAddPaymentInfo: false,
  trackAddToWishlist: false,
  trackCompleteRegistration: false,
  googleAnalyticsId: "",
  gtmContainerId: "",
  tiktokPixelId: "",
  requireConsent: false,
  customerLogin: false,
};

const filled = (value: string | undefined, fallback: string) => (value?.trim() ? value.trim() : fallback);

export function resolveStoreSettings(raw: StorefrontSettingsResponse | null, homeConfig: HomeConfig | null = null): StoreSettings {
  if (!raw) return DEFAULT_SETTINGS;
  const home = raw.homepage ?? {};
  const d = DEFAULT_SETTINGS;
  return {
    home: homeConfig ?? EMPTY_HOME,
    storeName: filled(raw.store?.name, d.storeName),
    announcementText: filled(home.announcementText, d.announcementText),
    heroBadge: filled(home.heroBadge, d.heroBadge),
    heroTitle: filled(home.heroTitle, d.heroTitle),
    heroSubtitle: filled(home.heroSubtitle, d.heroSubtitle),
    hotline: filled(raw.store?.hotline, d.hotline),
    freeDeliveryText: filled(home.freeDeliveryText, d.freeDeliveryText),
    // Only a real, enabled Meta Pixel is injected; ids are validated where they are used.
    metaPixelId: raw.tracking?.metaEnabled ? raw.tracking.metaPixelId.trim() : "",
    trackPageView: raw.tracking?.trackPageView !== false,
    trackViewContent: raw.tracking?.trackViewContent === true,
    trackAddToCart: raw.tracking?.trackAddToCart === true,
    trackInitiateCheckout: raw.tracking?.trackInitiateCheckout === true,
    trackPurchase: raw.tracking?.trackPurchase === true,
    trackSearch: raw.tracking?.trackSearch === true,
    trackAddPaymentInfo: raw.tracking?.trackAddPaymentInfo === true,
    trackAddToWishlist: raw.tracking?.trackAddToWishlist === true,
    trackCompleteRegistration: raw.tracking?.trackCompleteRegistration === true,
    googleAnalyticsId: raw.tracking?.googleAnalyticsId?.trim() ?? "",
    gtmContainerId: raw.tracking?.gtmContainerId?.trim() ?? "",
    tiktokPixelId: raw.tracking?.tiktokPixelId?.trim() ?? "",
    requireConsent: raw.tracking?.requireConsent === true,
    customerLogin: raw.customerLogin === true,
  };
}

/** Never cached: the API does not cache it either, so an admin save shows on the next page load. */
export async function fetchStorefrontSettings(): Promise<StoreSettings> {
  try {
    const [res, home] = await Promise.all([fetch(`${getApiBaseUrl()}/storefront/settings`, { cache: "no-store" }), fetchJson<HomeConfig>("/storefront/home-config")]);
    if (!res.ok) return DEFAULT_SETTINGS;
    return resolveStoreSettings((await res.json()) as StorefrontSettingsResponse, home);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** The methods enabled in Settings > Payment, in the owner's order. Empty when the API cannot be reached. */
export async function fetchPaymentMethods(): Promise<PaymentMethodOption[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/storefront/settings`, { cache: "no-store" });
    if (!res.ok) return [];
    return ((await res.json()) as StorefrontSettingsResponse).paymentMethods ?? [];
  } catch {
    return [];
  }
}

/** The fee of a method for an amount before the fee (taka), rounded half up to a whole paisa like the server. */
export function paymentFeeOf(method: Pick<PaymentMethodOption, "feeType" | "feeValue">, base: number): number {
  if (method.feeType === "fixed") return method.feeValue;
  if (method.feeType === "percent") {
    const basisPoints = Math.round(method.feeValue * 100);
    return Math.floor((Math.round(base * 100) * basisPoints + 5000) / 10000) / 100;
  }
  return 0;
}
