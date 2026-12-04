import type { Metadata } from "next";
import { CartDrawer } from "@/components/cart-drawer";
import { AccountProvider } from "@/lib/account-context";
import { CartProvider } from "@/lib/cart-context";
import { StoreSettingsProvider } from "@/lib/store-settings";
import { fetchStorefrontSettings, resolveMediaUrl } from "@/lib/storefront-api";
import { TopLoader } from "@/components/top-loader";
import { ConsentBanner } from "@/components/consent-banner";
import { StorefrontTracker } from "@/components/storefront-tracker";
import { trackingConfigFrom } from "@/lib/tracking/config";
import { consentGiven, parseConsent, CONSENT_COOKIE } from "@/lib/tracking/consent";
import { trackingScripts } from "@/lib/tracking/scripts";
import { Footer } from "@/components/footer";
import { BottomNav } from "@/components/header/bottom-nav";
import { CartBar } from "@/components/header/cart-bar";
import { Header } from "@/components/header/header";
import { MobileDrawer } from "@/components/header/mobile-drawer";
import { NavProvider } from "@/lib/nav-context";
import { NavUiProvider } from "@/lib/nav-ui";
import { fetchNavigation } from "@/lib/storefront-api";
import { cookies } from "next/headers";
import { getServerText } from "@/lib/server-lang";
import { fill } from "@/lib/text-utils";

import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const [settings, { s }] = await Promise.all([fetchStorefrontSettings(), getServerText()]);
  const { seo } = settings.home;
  const title = seo.siteTitle || fill(s.meta.title, { name: settings.storeName });
  const description = seo.metaDescription || fill(s.meta.description, { name: settings.storeName });
  const image = resolveMediaUrl(seo.ogImageUrl || null);
  return {
    title,
    description,
    keywords: seo.keywords || undefined,
    openGraph: {
      title,
      description,
      siteName: settings.storeName,
      type: "website",
      images: image ? [{ url: image }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

/** The above-the-fold weights, preloaded so the first paint uses the final font. */
const FONTS = [
  "hind-siliguri-400-bengali.woff2",
  "hind-siliguri-600-bengali.woff2",
  "hind-siliguri-700-bengali.woff2",
  "hind-siliguri-400-latin.woff2",
];

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [settings, navigation, cookieStore] = await Promise.all([
    fetchStorefrontSettings(),
    fetchNavigation(),
    cookies(),
  ]);
  const lang = cookieStore.get("locale")?.value === "en" ? "en" : "bn";
  const tracking = trackingConfigFrom(settings);
  const consentChoice = parseConsent(cookieStore.get(CONSENT_COOKIE)?.value);
  const scripts = trackingScripts(tracking, consentGiven(tracking, consentChoice));
  return (
    <html lang={lang}>
      <head>
        {FONTS.map((file) => (
          <link
            key={file}
            rel="preload"
            href={`/fonts/${file}`}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        ))}
        {scripts.map((script) =>
          script.src ? (
            <script key={script.id} async src={script.src} />
          ) : (
            <script key={script.id} dangerouslySetInnerHTML={{ __html: script.code ?? "" }} />
          ),
        )}
      </head>
      <body className="min-h-screen bg-surface text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
        <TopLoader />
        <StorefrontTracker config={tracking} />

        <StoreSettingsProvider value={settings}>
          <AccountProvider>
            <CartProvider>
              <NavProvider value={navigation}>
                <NavUiProvider>
                  <Header />
                  <div id="main">{children}</div>
                  <Footer />
                  <CartBar />
                  <BottomNav />
                  <MobileDrawer />
                  <CartDrawer />
                  <ConsentBanner config={tracking} initialChoice={consentChoice} />
                </NavUiProvider>
              </NavProvider>
            </CartProvider>
          </AccountProvider>
        </StoreSettingsProvider>
      </body>
    </html>
  );
}
