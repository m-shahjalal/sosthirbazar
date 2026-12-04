import { googleConsentSignals } from "./consent";
import type { TrackingConfig } from "./types";

export interface TrackingScript {
  id: string;
  /** Inline code. */
  code?: string;
  /** An external script, loaded async. */
  src?: string;
}

/**
 * The provider scripts the layout writes into `<head>`, in the order they must run. Every id was validated in
 * `trackingConfigFrom`. Consent is set before anything else: Google consent mode v2 defaults, Meta `revoke`,
 * TikTok `holdConsent`, so nothing is stored or sent until the visitor agrees (when the store asks).
 * `granted` is the choice saved in the visitor's cookie, or true when the store does not ask.
 */
export function trackingScripts(config: TrackingConfig, granted: boolean): TrackingScript[] {
  const scripts: TrackingScript[] = [];
  const google = Boolean(config.googleAnalyticsId || config.gtmContainerId);

  if (google) {
    const signals = JSON.stringify(googleConsentSignals(granted));
    const wait = granted ? "" : ",wait_for_update:500";
    scripts.push({
      id: "gtag-consent",
      code: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{...${signals}${wait}});`,
    });
  }
  if (config.metaPixelId) {
    scripts.push({
      id: "meta-pixel",
      code: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');${granted ? "" : "fbq('consent','revoke');"}fbq('init','${config.metaPixelId}');`,
    });
  }
  if (config.gtmContainerId) {
    scripts.push({
      id: "gtm",
      code: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${config.gtmContainerId}');`,
    });
  }
  if (config.tiktokPixelId) {
    scripts.push({
      id: "tiktok-pixel",
      code: `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=r;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};n=document.createElement("script");n.type="text/javascript";n.async=!0;n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};${granted ? "" : "ttq.holdConsent();"}ttq.load('${config.tiktokPixelId}');}(window,document,'ttq');`,
    });
  }
  if (config.googleAnalyticsId) {
    scripts.push({ id: "ga-lib", src: `https://www.googletagmanager.com/gtag/js?id=${config.googleAnalyticsId}` });
    // Page views are sent by `track("PageView")`, once per navigation, so the config call must not send one too.
    scripts.push({ id: "ga-config", code: `gtag('js',new Date());gtag('config','${config.googleAnalyticsId}',{send_page_view:false});` });
  }
  return scripts;
}
