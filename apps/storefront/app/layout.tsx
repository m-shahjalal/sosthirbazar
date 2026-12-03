import type { Metadata } from "next";
import { CartDrawer } from "@/components/CartDrawer";
import { AccountProvider } from "@/lib/account-context";
import { CartProvider } from "@/lib/cart-context";
import { StoreSettingsProvider } from "@/lib/store-settings";
import { fetchStorefrontSettings } from "@/lib/storefront-api";
import { TopLoader } from "@/components/TopLoader";

import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await fetchStorefrontSettings();
  return {
    title: `${settings.storeName} | প্রতিদিনের তাজা বাজার ও গ্রোসারি`,
    description: `${settings.storeName} - তাজা সবজি, চাল, ডাল, মাছ-মাংস, দুধ-ডিম এবং নিত্যপ্রয়োজনীয় গ্রোসারি পণ্যের নির্ভরযোগ্য অনলাইন শপ।`,
  };
}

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
  const settings = await fetchStorefrontSettings();
  const pixelId = PIXEL_ID.test(settings.metaPixelId)
    ? settings.metaPixelId
    : "";
  const gaId = GA_ID.test(settings.googleAnalyticsId)
    ? settings.googleAnalyticsId
    : "";
  return (
    <html lang="bn">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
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
              {children}
              <CartDrawer />
            </CartProvider>
          </AccountProvider>
        </StoreSettingsProvider>
      </body>
    </html>
  );
}
