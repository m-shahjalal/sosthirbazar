import type { Metadata } from "next";
import { CartDrawer } from "@/components/cart-drawer";
import { AccountProvider } from "@/lib/account-context";
import { CartProvider } from "@/lib/cart-context";
import { StoreSettingsProvider } from "@/lib/store-settings";
import { fetchStorefrontSettings } from "@/lib/storefront-api";
import { resolveLang } from "@/lib/locale";
import { absoluteImageUrl, getSiteOrigin } from "@/lib/site";
import { JsonLd } from "@/components/json-ld";
import { siteJsonLd } from "@/lib/structured-data";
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
  const [settings, { s }, origin] = await Promise.all([fetchStorefrontSettings(), getServerText(), getSiteOrigin()]);
  const { seo } = settings.home;
  const title = seo.siteTitle || fill(s.meta.title, { name: settings.storeName });
  const description = seo.metaDescription || fill(s.meta.description, { name: settings.storeName });
  const image = absoluteImageUrl(seo.ogImageUrl, origin);
  return {
    metadataBase: origin ? new URL(origin) : undefined,
    // Every page names itself and gets the brand after it: "<page> | স্বস্তির বাজার". The home page is the default.
    title: { default: title, template: `%s | ${settings.storeName}` },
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
  const lang = resolveLang(cookieStore.get("locale")?.value);
  const origin = await getSiteOrigin();
  const site = siteJsonLd({
    name: settings.storeName,
    origin,
    logo: absoluteImageUrl("/logo.png", origin),
    phone: settings.home.info.hotline,
    email: settings.home.info.email,
  });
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
      <body className="min-h-screen bg-surface pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0 text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
        {site ? <JsonLd data={site} /> : null}
        <TopLoader />
        <StorefrontTracker config={tracking} />

        <StoreSettingsProvider value={settings}>
          <AccountProvider>
            <CartProvider>
              <NavProvider value={navigation}>
                <NavUiProvider>
                  <Header />
                  {/* The page's one main landmark and the skip link target; pages render plain divs inside. */}
                  <main id="main">
                    {children}
                  </main>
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
