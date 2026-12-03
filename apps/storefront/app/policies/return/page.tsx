import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowLeft, IconRefresh } from "@tabler/icons-react";

export const metadata: Metadata = {
  title: "রিটার্ন পলিসি | স্বস্তির বাজার",
  description:
    "স্বস্তির বাজারের পণ্য ফেরত ও রিফান্ড নীতি সম্পর্কে বিস্তারিত জানুন।",
};

export default function ReturnPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-emerald-700"
      >
        <IconArrowLeft className="h-4 w-4" />
        স্টোরে ফিরে যান
      </Link>

      <div className="mb-8 flex items-center gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100">
          <IconRefresh className="h-6 w-6 text-amber-700" />
        </span>
        <h1 className="text-2xl font-bold text-slate-900">রিটার্ন পলিসি</h1>
      </div>

      <div className="space-y-8 text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            আমাদের প্রতিশ্রুতি
          </h2>
          <p>
            স্বস্তির বাজার সর্বদা তাজা ও মানসম্পন্ন পণ্য সরবরাহ করতে প্রতিশ্রুতিবদ্ধ।
            কোনো পণ্যে সমস্যা থাকলে আমরা তাৎক্ষণিক ব্যবস্থা নেব।
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            কোন ক্ষেত্রে রিটার্ন গ্রহণযোগ্য
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="list-disc">
              পণ্য পচা, নষ্ট বা অখাদ্য অবস্থায় ডেলিভারি হলে।
            </li>
            <li className="list-disc">
              অর্ডার করা পণ্যের সাথে ডেলিভারিকৃত পণ্য মিলে না গেলে।
            </li>
            <li className="list-disc">
              প্যাকেজিং মারাত্মকভাবে ক্ষতিগ্রস্ত হলে।
            </li>
            <li className="list-disc">
              ওজনে বা পরিমাণে উল্লেখযোগ্য ঘাটতি থাকলে।
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            রিটার্ন প্রক্রিয়া
          </h2>
          <ol className="space-y-2 pl-4">
            <li className="list-decimal">
              ডেলিভারির সময়ই পণ্য পরীক্ষা করুন।
            </li>
            <li className="list-decimal">
              সমস্যা থাকলে ডেলিভারিম্যানকে জানান অথবা আমাদের সাথে যোগাযোগ
              করুন।
            </li>
            <li className="list-decimal">
              সমস্যাযুক্ত পণ্যের ছবি তুলে রাখুন (প্রয়োজনে পাঠাতে হতে পারে)।
            </li>
            <li className="list-decimal">
              আমরা যাচাই করে প্রতিস্থাপন অথবা রিফান্ড দেব।
            </li>
          </ol>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            রিফান্ড নীতি
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="list-disc">
              COD অর্ডারে সমস্যা হলে পরবর্তী অর্ডারে ক্রেডিট বা পণ্য
              প্রতিস্থাপন করা হবে।
            </li>
            <li className="list-disc">
              অনলাইন পেমেন্টে রিফান্ড ৩–৫ কার্যদিবসের মধ্যে প্রক্রিয়া করা
              হবে।
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            যোগাযোগ
          </h2>
          <p>
            যেকোনো সমস্যার জন্য আমাদের{" "}
            <Link href="/contact" className="font-medium text-emerald-700 hover:underline">
              যোগাযোগ পেজে
            </Link>{" "}
            আসুন অথবা সরাসরি ফোন করুন।
          </p>
        </section>
      </div>
    </main>
  );
}
