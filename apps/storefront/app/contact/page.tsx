import type { Metadata } from "next";
import Link from "next/link";
import {
  IconArrowLeft,
  IconBrandFacebook,
  IconBrandWhatsapp,
  IconClock,
  IconMapPin,
  IconPhone,
} from "@tabler/icons-react";

export const metadata: Metadata = {
  title: "যোগাযোগ | স্বস্তির বাজার",
  description:
    "স্বস্তির বাজারের সাথে যোগাযোগ করুন - ফোন, হোয়াটসঅ্যাপ বা ফেসবুকের মাধ্যমে।",
};

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-emerald-700"
      >
        <IconArrowLeft className="h-4 w-4" />
        স্টোরে ফিরে যান
      </Link>

      <h1 className="mb-2 text-2xl font-bold text-slate-900">যোগাযোগ করুন</h1>
      <p className="mb-10 text-sm text-slate-500">
        আমরা সবসময় আপনার পাশে আছি। যেকোনো প্রশ্ন বা সমস্যায় আমাদের সাথে
        যোগাযোগ করুন।
      </p>

      <div className="grid gap-5 sm:grid-cols-2">
        {/* Phone */}
        <a
          href="tel:+8801700000000"
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
            <IconPhone className="h-5 w-5 text-emerald-700" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              ফোন
            </p>
            <p className="text-sm font-semibold text-slate-900">
              +৮৮ ০১৭০০-০০০০০০
            </p>
            <p className="mt-1 text-xs text-slate-500">
              সকাল ৮টা – রাত ১০টা (প্রতিদিন)
            </p>
          </div>
        </a>

        {/* WhatsApp */}
        <a
          href="https://wa.me/8801700000000"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-green-300 hover:shadow-sm"
        >
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-50">
            <IconBrandWhatsapp className="h-5 w-5 text-green-700" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              হোয়াটসঅ্যাপ
            </p>
            <p className="text-sm font-semibold text-slate-900">
              মেসেজ করুন
            </p>
            <p className="mt-1 text-xs text-slate-500">
              দ্রুত রিপ্লাই পাওয়ার জন্য
            </p>
          </div>
        </a>

        {/* Facebook */}
        <a
          href="https://facebook.com/sosthirbazarstore"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:shadow-sm"
        >
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50">
            <IconBrandFacebook className="h-5 w-5 text-blue-700" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              ফেসবুক
            </p>
            <p className="text-sm font-semibold text-slate-900">
              Sosthirbazar Store
            </p>
            <p className="mt-1 text-xs text-slate-500">
              পেজে মেসেজ বা কমেন্ট করুন
            </p>
          </div>
        </a>

        {/* Location */}
        <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50">
            <IconMapPin className="h-5 w-5 text-rose-600" />
          </span>
          <div>
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
              ঠিকানা
            </p>
            <p className="text-sm font-semibold text-slate-900">ঢাকা, বাংলাদেশ</p>
            <p className="mt-1 text-xs text-slate-500">
              অনলাইন অর্ডারভিত্তিক হোম ডেলিভারি
            </p>
          </div>
        </div>
      </div>

      {/* Business hours */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <IconClock className="h-4 w-4 text-slate-500" />
          ব্যবসায়িক সময়সূচি
        </div>
        <div className="space-y-1.5 text-sm text-slate-600">
          <div className="flex justify-between">
            <span>শনিবার – বৃহস্পতিবার</span>
            <span className="font-medium">সকাল ৮টা – রাত ১০টা</span>
          </div>
          <div className="flex justify-between">
            <span>শুক্রবার</span>
            <span className="font-medium">দুপুর ২টা – রাত ১০টা</span>
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 text-xs text-slate-500">
        <Link href="/policies/delivery" className="hover:text-emerald-700 hover:underline">
          ডেলিভারি পলিসি
        </Link>
        <span>·</span>
        <Link href="/policies/return" className="hover:text-emerald-700 hover:underline">
          রিটার্ন পলিসি
        </Link>
      </div>
    </main>
  );
}
