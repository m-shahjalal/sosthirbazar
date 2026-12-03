import type { MessageShape } from "./shape";

export const en = {
  confirm: "Confirm",
  cancel: "Cancel",
  close: "Close",
  retry: "Try again",
  actionFailed: "The action failed. Please try again.",
  contentFailed: "This content could not be shown.",
  typeToConfirm: "Type {text} to confirm",
} as const;

export const bn: MessageShape<typeof en> = {
  confirm: "নিশ্চিত করুন",
  cancel: "বাতিল",
  close: "বন্ধ করুন",
  retry: "আবার চেষ্টা করুন",
  actionFailed: "কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।",
  contentFailed: "এই অংশটি দেখানো যায়নি।",
  typeToConfirm: "নিশ্চিত করতে {text} লিখুন",
};
