import type { MessageShape } from "./shape";

export const en = {
  skipToContent: "Skip to main content",
  mainNavigation: "Main navigation",
  toggleSidebar: "Toggle sidebar",
  breadcrumb: "Breadcrumb",
  back: "Back",
  backTo: "Back to {name}",
  breadcrumbMore: "Show hidden pages",
  loadingPage: "Loading page",
  loadingContent: "Loading content",
  settingsSections: "Settings sections",
  formActions: "Form actions",
  additionalInfo: "Additional information",
  state: {
    forbidden: {
      title: "You do not have access",
      description:
        "Your account is not allowed to view this page. Ask an administrator for access.",
    },
    notFound: {
      title: "Page not found",
      description: "The page you are looking for does not exist or has been moved.",
    },
    error: {
      title: "Something went wrong",
      description: "This page could not be loaded. Try again in a moment.",
      retry: "Try again",
      reference: "Reference: {id}",
    },
    empty: {
      title: "Nothing here yet",
      description: "There is no content to show on this page.",
    },
  },
} as const;

export const bn: MessageShape<typeof en> = {
  skipToContent: "মূল কনটেন্টে যান",
  mainNavigation: "প্রধান নেভিগেশন",
  toggleSidebar: "সাইডবার খুলুন বা বন্ধ করুন",
  breadcrumb: "ব্রেডক্রাম্ব",
  back: "ফিরে যান",
  backTo: "{name} পাতায় ফিরে যান",
  breadcrumbMore: "লুকানো পাতা দেখুন",
  loadingPage: "পাতা লোড হচ্ছে",
  loadingContent: "কনটেন্ট লোড হচ্ছে",
  settingsSections: "সেটিংসের বিভাগসমূহ",
  formActions: "ফর্মের কাজসমূহ",
  additionalInfo: "অতিরিক্ত তথ্য",
  state: {
    forbidden: {
      title: "আপনার প্রবেশাধিকার নেই",
      description:
        "আপনার অ্যাকাউন্টের এই পাতা দেখার অনুমতি নেই। প্রবেশাধিকারের জন্য অ্যাডমিনিস্ট্রেটরের সাথে যোগাযোগ করুন।",
    },
    notFound: {
      title: "পাতাটি পাওয়া যায়নি",
      description: "আপনি যে পাতাটি খুঁজছেন তা নেই অথবা অন্য জায়গায় সরানো হয়েছে।",
    },
    error: {
      title: "কিছু একটা ভুল হয়েছে",
      description: "পাতাটি লোড করা যায়নি। একটু পরে আবার চেষ্টা করুন।",
      retry: "আবার চেষ্টা করুন",
      reference: "রেফারেন্স: {id}",
    },
    empty: {
      title: "এখানে এখনো কিছু নেই",
      description: "এই পাতায় দেখানোর মতো কোনো কনটেন্ট নেই।",
    },
  },
};
