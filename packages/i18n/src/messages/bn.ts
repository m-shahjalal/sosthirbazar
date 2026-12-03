import { bn as admin } from "./admin";
import { bn as command } from "./command";
import type { Messages } from "./en";
import { bn as form } from "./form";
import { bn as layout } from "./layout";
import { bn as overlay } from "./overlay";
import { bn as storefront } from "./storefront";
import { bn as table } from "./table";
import { bn as ui } from "./ui";

export const bn: Messages = {
  app: { title: "স্বস্তির বাজার" },
  home: {
    heading: "স্বাগতম",
    description: "এই কনটেন্ট একটি শেয়ার্ড প্যাকেজ থেকে এসেছে।",
    records: "রেকর্ড",
    updated: "হালনাগাদ",
  },
  locale: { label: "ভাষা", en: "English", bn: "বাংলা" },
  theme: { label: "থিম", light: "হালকা", dark: "গাঢ়" },
  showcase: { title: "কম্পোনেন্ট শোকেস", search: "বিভাগ খুঁজুন" },
  notFound: { title: "পৃষ্ঠাটি পাওয়া যায়নি" },
  error: { title: "কিছু একটা ভুল হয়েছে" },
  ui,
  table,
  form,
  layout,
  overlay,
  command,
  storefront,
  admin,
};
