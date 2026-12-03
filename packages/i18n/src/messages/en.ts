import { en as admin } from "./admin";
import { en as command } from "./command";
import { en as form } from "./form";
import { en as layout } from "./layout";
import { en as overlay } from "./overlay";
import type { MessageShape } from "./shape";
import { en as storefront } from "./storefront";
import { en as table } from "./table";
import { en as ui } from "./ui";
export const en = {
  app: { title: "Sosthirbazar Store" },
  home: {
    heading: "Welcome",
    description: "This content comes from a shared package.",
    records: "Records",
    updated: "Updated",
  },
  locale: { label: "Language", en: "English", bn: "বাংলা" },
  theme: { label: "Theme", light: "Light", dark: "Dark" },
  showcase: { title: "Component showcase", search: "Search sections" },
  notFound: { title: "Page not found" },
  error: { title: "Something went wrong" },
  ui,
  table,
  form,
  layout,
  overlay,
  command,
  storefront,
  admin,
} as const;

export type Messages = MessageShape<typeof en>;
