import { cookies } from "next/headers";
import { messages } from "@bagdad/i18n/catalog";
import { resolveLang } from "./locale";

/** The shop language on the server: the same `locale` cookie the client reads (lib/text.tsx), Bangla when there is none or the English shop is switched off (lib/locale.ts). */
export async function getServerText() {
  const store = await cookies();
  const lang = resolveLang(store.get("locale")?.value);
  return { lang, s: messages[lang].storefront };
}
