import type { MessageShape } from "./shape";

export const en = {
  open: "Commands",
  title: "Command palette",
  description: "Type to find an action, then press Enter.",
  search: "Search commands",
  results: "{count, plural, =0 {No results} one {# result} other {# results}}",
  failed: "The command failed. Please try again.",
} as const;

export const bn: MessageShape<typeof en> = {
  open: "কমান্ড",
  title: "কমান্ড প্যালেট",
  description: "কাজ খুঁজতে লিখুন, তারপর এন্টার চাপুন।",
  search: "কমান্ড খুঁজুন",
  results: "{count, plural, =0 {কোনো ফল নেই} other {#টি ফল}}",
  failed: "কমান্ডটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।",
};
