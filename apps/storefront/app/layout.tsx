import type { Metadata } from "next";
import { CartDrawer } from "@/components/CartDrawer";
import { AccountProvider } from "@/lib/account-context";
import { CartProvider } from "@/lib/cart-context";
import { StoreSettingsProvider } from "@/lib/store-settings";
import { fetchStorefrontSettings, resolveMediaUrl } from "@/lib/storefront-api";
import { TopLoader } from "@/components/TopLoader";
import { Footer } from "@/components/Footer";
import { BottomNav } from "@/components/header/BottomNav";
import { CartBar } from "@/components/header/CartBar";
import { Header } from "@/components/header/Header";
import { MobileDrawer } from "@/components/header/MobileDrawer";
import { NavProvider } from "@/lib/nav-context";
import { NavUiProvider } from "@/lib/nav-ui";
import { fetchNavigation } from "@/lib/storefront-api";
import { cookies } from "next/headers";

import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await fetchStorefrontSettings();
  const { seo } = settings.home;
  const title = seo.siteTitle || `${settings.storeName} | প্রতিদিনের তাজা বাজার ও গ্রোসারি`;
  const description =
    seo.metaDescription ||
    `${settings.storeName} - তাজা সবজি, চাল, ডাল, মাছ-মাংস, দুধ-ডিম এবং নিত্যপ্রয়োজনীয় গ্রোসারি পণ্যের নির্ভরযোগ্য অনলাইন শপ।`;
  const image = resolveMediaUrl(seo.ogImageUrl || null);
  return {
    title,
    description,
    keywords: seo.keywords || undefined,
    openGraph: { title, description, siteName: settings.storeName, type: "website", images: image ? [{ url: image }] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}

/** The above-the-fold weights, preloaded so the first paint uses the final font. */
const FONTS = ["hind-siliguri-400-bengali.woff2", "hind-siliguri-600-bengali.woff2", "hind-siliguri-700-bengali.woff2", "hind-siliguri-400-latin.woff2"];

/** Ids come from the admin; only a plain id is ever written into a script. */
const PIXEL_ID = /^\d{5,20}$/;
const GA_ID = /^[A-Za-z0-9-]{4,30}$/;

function metaPixelScript(id: string, pageView: boolean) {
  return `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${id}');${pageView ? "fbq('track','PageView');" : ""}`;
}

function googleAnalyticsScript(id: string) {
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${id}');`;
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [settings, navigation, cookieStore] = await Promise.all([fetchStorefrontSettings(), fetchNavigation(), cookies()]);
  const lang = cookieStore.get("locale")?.value === "en" ? "en" : "bn";
  const pixelId = PIXEL_ID.test(settings.metaPixelId)
    ? settings.metaPixelId
    : "";
  const gaId = GA_ID.test(settings.googleAnalyticsId)
    ? settings.googleAnalyticsId
    : "";
  return (
    <html lang={lang}>
      <head>
        {FONTS.map((file) => (
          <link key={file} rel="preload" href={`/fonts/${file}`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
        {pixelId || gaId ? (
          <script
            dangerouslySetInnerHTML={{
              __html: `window.__bgTrack=${JSON.stringify({
                ViewContent: settings.trackViewContent,
                AddToCart: settings.trackAddToCart,
                InitiateCheckout: settings.trackInitiateCheckout,
                Purchase: settings.trackPurchase,
              })};`,
            }}
          />
        ) : null}
        {pixelId ? (
          <script
            dangerouslySetInnerHTML={{
              __html: metaPixelScript(pixelId, settings.trackPageView),
            }}
          />
        ) : null}
        {gaId ? (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
            />
            <script
              dangerouslySetInnerHTML={{ __html: googleAnalyticsScript(gaId) }}
            />
          </>
        ) : null}
      </head>
      <body className="min-h-screen bg-[#f8faf9] text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
        <TopLoader />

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
                </NavUiProvider>
              </NavProvider>
            </CartProvider>
          </AccountProvider>
        </StoreSettingsProvider>
      </body>
    </html>
  );
}
