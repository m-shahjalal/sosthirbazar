import type { ReactNode } from "react";
import Link from "next/link";
import { IconArrowLeft } from "@tabler/icons-react";
import { fill } from "@/lib/text-utils";

export interface PolicySection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly items: readonly string[];
  readonly ordered: boolean;
}

/** A policy page: a title with an icon, then sections of text and bullet or numbered lists. Texts come from the i18n catalog. */
export function PolicyPage({
  back,
  title,
  icon,
  sections,
  name,
  footer,
}: {
  back: string;
  title: string;
  icon: ReactNode;
  sections: readonly PolicySection[];
  name: string;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/" className="mb-8 inline-flex min-h-11 items-center gap-1.5 text-sm text-slate-600 hover:text-emerald-700">
        <IconArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        {back}
      </Link>
      <div className="mb-8 flex items-center gap-3">
        {icon}
        <h1 className="text-2xl font-bold leading-[1.35] text-slate-900">{title}</h1>
      </div>
      <div className="space-y-8 text-sm leading-relaxed text-slate-700">
        {sections.map((section) => {
          const List = section.ordered ? "ol" : "ul";
          return (
            <section key={section.heading}>
              <h2 className="mb-3 text-base font-semibold leading-[1.35] text-slate-900">{section.heading}</h2>
              {section.paragraphs.map((text) => (
                <p key={text}>{fill(text, { name })}</p>
              ))}
              {section.items.length > 0 ? (
                <List className="space-y-2 ps-4">
                  {section.items.map((item) => (
                    <li key={item} className={section.ordered ? "list-decimal" : "list-disc"}>
                      {item}
                    </li>
                  ))}
                </List>
              ) : null}
            </section>
          );
        })}
        {footer}
      </div>
    </div>
  );
}
