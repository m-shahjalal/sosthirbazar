import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowLeft, IconTruckDelivery } from "@tabler/icons-react";

export const metadata: Metadata = {
  title: "ডেলিভারি পলিসি | স্বস্তির বাজার",
  description:
    "স্বস্তির বাজারের ডেলিভারি নিয়ম, চার্জ, এলাকা ও সময়সীমা সম্পর্কে বিস্তারিত জানুন।",
};

export default function DeliveryPolicyPage() {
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
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100">
          <IconTruckDelivery className="h-6 w-6 text-emerald-700" />
        </span>
        <h1 className="text-2xl font-bold text-slate-900">ডেলিভারি পলিসি</h1>
      </div>

      <div className="space-y-8 text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            ডেলিভারি এলাকা
          </h2>
          <p>
            আমরা বর্তমানে ঢাকার নির্বাচিত এলাকায় হোম ডেলিভারি দিয়ে থাকি।
            চেকআউটের সময় আপনার ডেলিভারি জোন নির্বাচন করুন।
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            ডেলিভারি চার্জ
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="list-disc">
              প্রতিটি জোনের জন্য আলাদা ডেলিভারি চার্জ প্রযোজ্য।
            </li>
            <li className="list-disc">
              ৳১,০০০ বা তার বেশি অর্ডারে <strong>বিনামূল্যে ডেলিভারি</strong>{" "}
              পাবেন (নির্দিষ্ট জোনের ক্ষেত্রে)।
            </li>
            <li className="list-disc">
              চেকআউটে নির্বাচিত জোনের চার্জ স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            ডেলিভারি সময়
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="list-disc">
              সাধারণত অর্ডার নিশ্চিত হওয়ার ৪৫–৯০ মিনিটের মধ্যে ডেলিভারি দেওয়া
              হয়।
            </li>
            <li className="list-disc">
              সকাল ৮টা থেকে রাত ১০টার মধ্যে ডেলিভারি পাওয়া যায়।
            </li>
            <li className="list-disc">
              পিক আওয়ার বা আবহাওয়া প্রতিকূল থাকলে সময় কিছুটা বিলম্ব হতে
              পারে।
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            ডেলিভারি স্লট
          </h2>
          <p>
            চেকআউটের সময় আপনি পছন্দের ডেলিভারি স্লট নির্বাচন করতে পারবেন
            (সকাল / দুপুর / সন্ধ্যা)।
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            পণ্য গ্রহণ না করলে
          </h2>
          <p>
            ডেলিভারির সময় আপনি পণ্য গ্রহণ না করলে আমাদের টিম আপনার সাথে
            যোগাযোগ করবে এবং পুনরায় ডেলিভারির ব্যবস্থা নেওয়া হবে।
          </p>
        </section>
      </div>
    </main>
  );
}
