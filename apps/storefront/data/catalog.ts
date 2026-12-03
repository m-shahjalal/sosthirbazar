export type CategoryId =
  | "all"
  | "vegetables"
  | "rice-lentils"
  | "dairy-eggs"
  | "fish-meat"
  | "oil-spices"
  | "beverages"
  | "bakery-snacks";

export interface Category {
  id: CategoryId;
  name: string;
  emoji: string;
  bgTint: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  categoryId: Exclude<CategoryId, "all">;
  unit: string;
  price: number;
  compareAtPrice?: number;
  emoji: string;
  bgTint: string;
  isOrganic?: boolean;
  isFeatured?: boolean;
  badge?: string;
  inStock: boolean;
  description: string;
}

export const FREE_DELIVERY_THRESHOLD = 1000;
export const DELIVERY_FEE = 60;

export const CATEGORIES: Category[] = [
  { id: "all", name: "সকল পণ্য", emoji: "🛒", bgTint: "bg-emerald-50" },
  { id: "vegetables", name: "তাজা সবজি ও ফল", emoji: "🥬", bgTint: "bg-lime-50" },
  { id: "rice-lentils", name: "চাল ও ডাল", emoji: "🌾", bgTint: "bg-amber-50" },
  { id: "dairy-eggs", name: "দুধ ও ডিম", emoji: "🥛", bgTint: "bg-sky-50" },
  { id: "fish-meat", name: "মাছ ও মাংস", emoji: "🐟", bgTint: "bg-cyan-50" },
  { id: "oil-spices", name: "তেল ও মসলা", emoji: "🫙", bgTint: "bg-orange-50" },
  { id: "beverages", name: "চা ও পানীয়", emoji: "🍵", bgTint: "bg-teal-50" },
  { id: "bakery-snacks", name: "বেকারি ও স্ন্যাকস", emoji: "🥐", bgTint: "bg-rose-50" },
];

export const PRODUCTS: Product[] = [
  {
    id: "p-1",
    slug: "deshi-tomato",
    name: "দেশি পাকা টমেটো",
    categoryId: "vegetables",
    unit: "১ কেজি",
    price: 75,
    compareAtPrice: 95,
    emoji: "🍅",
    bgTint: "bg-red-50/70",
    isOrganic: true,
    isFeatured: true,
    badge: "তাজা সংগ্রহ",
    inStock: true,
    description: "সরাসরি কৃষকের ক্ষেত থেকে সংগৃহীত রসালো দেশি পাকা টমেটো।",
  },
  {
    id: "p-2",
    slug: "lal-alu",
    name: "দেশি লাল আলু (বাছাইকৃত)",
    categoryId: "vegetables",
    unit: "২ কেজি",
    price: 110,
    compareAtPrice: 130,
    emoji: "🥔",
    bgTint: "bg-amber-50/70",
    isFeatured: true,
    inStock: true,
    description: "মাটি ছাড়া পরিষ্কার ও বাছাইকৃত তাজা লাল আলু।",
  },
  {
    id: "p-3",
    slug: "deshi-peyaj",
    name: "দেশি পেঁয়াজ",
    categoryId: "vegetables",
    unit: "১ কেজি",
    price: 105,
    emoji: "🧅",
    bgTint: "bg-purple-50/60",
    isFeatured: true,
    inStock: true,
    description: "ঝাঁঝালো ও শুকনো খাঁটি দেশি পেঁয়াজ।",
  },
  {
    id: "p-4",
    slug: "shobuj-malta",
    name: "তাজা সবুজ মাল্টা",
    categoryId: "vegetables",
    unit: "১ কেজি",
    price: 240,
    compareAtPrice: 280,
    emoji: "🍊",
    bgTint: "bg-orange-50/70",
    isOrganic: true,
    badge: "ভিটামিন সি",
    inStock: true,
    description: "মিষ্টি ও রসালো বাছাইকৃত মাল্টা, পরিবারের প্রতিদিনের পুষ্টির জন্য।",
  },
  {
    id: "p-5",
    slug: "miniket-chal",
    name: "প্রিমিয়াম মিনিকেট চাল",
    categoryId: "rice-lentils",
    unit: "৫ কেজি",
    price: 395,
    compareAtPrice: 430,
    emoji: "🍚",
    bgTint: "bg-stone-100/80",
    isFeatured: true,
    badge: "সেরা বিক্রিত",
    inStock: true,
    description: "চিকন ও ঝরঝরে ভাতের জন্য সেরা মানের বাছাইকৃত মিনিকেট চাল।",
  },
  {
    id: "p-6",
    slug: "chinigura-chal",
    name: "সুগন্ধি চিনিগুঁড়া পোলাও চাল",
    categoryId: "rice-lentils",
    unit: "১ কেজি",
    price: 155,
    emoji: "🌾",
    bgTint: "bg-amber-50/70",
    isOrganic: true,
    inStock: true,
    description: "দিনাজপুরের খাঁটি সুগন্ধি চিনিগুঁড়া চাল, পোলাও ও বিরিয়ানির জন্য আদর্শ।",
  },
  {
    id: "p-7",
    slug: "moshur-dal",
    name: "দেশি লাল মসুর ডাল",
    categoryId: "rice-lentils",
    unit: "১ কেজি",
    price: 145,
    compareAtPrice: 165,
    emoji: "🫘",
    bgTint: "bg-rose-50/70",
    isFeatured: true,
    inStock: true,
    description: "সহজে সিদ্ধ হয় এমন পরিষ্কার ও প্রোটিনসমৃদ্ধ দেশি মসুর ডাল।",
  },
  {
    id: "p-8",
    slug: "fresh-milk",
    name: "খাঁটি পাস্তুরিত তরল দুধ",
    categoryId: "dairy-eggs",
    unit: "১ লিটার",
    price: 95,
    emoji: "🥛",
    bgTint: "bg-sky-50/80",
    isFeatured: true,
    badge: "প্রতিদিন তাজা",
    inStock: true,
    description: "প্রতিদিন সকালে সংগৃহীত ও স্বাস্থ্যসম্মত উপায়ে পাস্তুরিত খাঁটি দুধ।",
  },
  {
    id: "p-9",
    slug: "farm-eggs",
    name: "তাজা লাল ডিম (ফার্ম)",
    categoryId: "dairy-eggs",
    unit: "১২ পিস",
    price: 150,
    compareAtPrice: 168,
    emoji: "🥚",
    bgTint: "bg-yellow-50/80",
    isFeatured: true,
    inStock: true,
    description: "পুষ্টিকর ও পরিষ্কার বাছাইকৃত তাজা লাল ডিমের ডজন প্যাক।",
  },
  {
    id: "p-10",
    slug: "ghee-jar",
    name: "খাঁটি গাওয়া ঘি",
    categoryId: "dairy-eggs",
    unit: "৪০০ গ্রাম",
    price: 580,
    compareAtPrice: 650,
    emoji: "🧈",
    bgTint: "bg-amber-50/80",
    isOrganic: true,
    badge: "১০০% খাঁটি",
    inStock: true,
    description: "সিরাজগঞ্জের ঐতিহ্যবাহী দানাদার খাঁটি গাওয়া ঘি।",
  },
  {
    id: "p-11",
    slug: "rui-fish",
    name: "তাজা রুই মাছ (কাটা ও পরিষ্কার)",
    categoryId: "fish-meat",
    unit: "১ কেজি",
    price: 380,
    compareAtPrice: 420,
    emoji: "🐟",
    bgTint: "bg-cyan-50/80",
    isFeatured: true,
    badge: "রেডি টু কুক",
    inStock: true,
    description: "ভালোভাবে আঁশ ছাড়িয়ে টুকরো করা তাজা নদীর রুই মাছ।",
  },
  {
    id: "p-12",
    slug: "broiler-chicken",
    name: "ড্রেসড ব্রয়লার মুরগি (স্কিনলেস)",
    categoryId: "fish-meat",
    unit: "১ কেজি",
    price: 295,
    emoji: "🍗",
    bgTint: "bg-orange-50/70",
    inStock: true,
    description: "হালাল উপায়ে প্রস্তুতকৃত সম্পূর্ণ পরিষ্কার ও স্কিনলেস মুরগি।",
  },
  {
    id: "p-13",
    slug: "soybean-oil",
    name: "ফর্টিফাইড সয়াবিন তেল",
    categoryId: "oil-spices",
    unit: "৫ লিটার",
    price: 845,
    compareAtPrice: 890,
    emoji: "🫗",
    bgTint: "bg-yellow-50/70",
    isFeatured: true,
    badge: "সাশ্রয়ী প্যাক",
    inStock: true,
    description: "ভিটামিন এ ও ডি সমৃদ্ধ পরিশোধিত সয়াবিন তেল ৫ লিটার জার।",
  },
  {
    id: "p-14",
    slug: "mustard-oil",
    name: "ঘানি ভাঙা খাঁটি সরিষার তেল",
    categoryId: "oil-spices",
    unit: "১ লিটার",
    price: 320,
    emoji: "🌻",
    bgTint: "bg-amber-50/80",
    isOrganic: true,
    inStock: true,
    description: "দেশি সরিষা থেকে কাঠের ঘানিতে ভাঙা ঝাঁঝালো খাঁটি তেল।",
  },
  {
    id: "p-15",
    slug: "holud-gura",
    name: "খাঁটি হলুদ ও মরিচ গুঁড়া কম্বো",
    categoryId: "oil-spices",
    unit: "২×২০০ গ্রাম",
    price: 195,
    compareAtPrice: 230,
    emoji: "🌶️",
    bgTint: "bg-red-50/70",
    inStock: true,
    description: "কোনো কৃত্রিম রঙ ছাড়াই রোদে শুকানো বাছাইকৃত হলুদ ও মরিচের গুঁড়া।",
  },
  {
    id: "p-16",
    slug: "sylhet-tea",
    name: "সিলেটের স্পেশাল চা পাতা",
    categoryId: "beverages",
    unit: "৪০০ গ্রাম",
    price: 215,
    compareAtPrice: 245,
    emoji: "🍵",
    bgTint: "bg-emerald-50/70",
    isFeatured: true,
    badge: "কড়া লিকার",
    inStock: true,
    description: "সিলেটের বাগানের সেরা কুঁড়ি থেকে তৈরি সতেজ ও কড়া লিকারের চা।",
  },
  {
    id: "p-17",
    slug: "sundarban-honey",
    name: "সুন্দরবনের প্রাকৃতিক মধু",
    categoryId: "beverages",
    unit: "৫০০ গ্রাম",
    price: 490,
    compareAtPrice: 560,
    emoji: "🍯",
    bgTint: "bg-amber-50/80",
    isOrganic: true,
    badge: "অর্গানিক",
    inStock: true,
    description: "সুন্দরবন থেকে সংগৃহীত ১০০% অপরিশোধিত খাঁটি খলিশা মধু।",
  },
  {
    id: "p-18",
    slug: "milk-bread",
    name: "তাজা মিল্ক ব্রেড (স্লাইসড)",
    categoryId: "bakery-snacks",
    unit: "৪০০ গ্রাম",
    price: 65,
    emoji: "🍞",
    bgTint: "bg-orange-50/60",
    inStock: true,
    description: "সকালের নাস্তার জন্য নরম ও সুস্বাদু স্লাইসড মিল্ক ব্রেড।",
  },
];

export function formatBdt(amount: number): string {
  return `৳${amount.toLocaleString("bn-BD")}`;
}

export function getDiscountPercent(price: number, compareAtPrice?: number): number | null {
  if (!compareAtPrice || compareAtPrice <= price) return null;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}
