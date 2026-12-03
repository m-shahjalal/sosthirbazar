import { type ReactNode, useId } from "react";

/** A titled group of demos. Every section page starts at h3, below the page h2. */
export function Block({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-3">
      <h3 id={id} className="font-medium text-base">
        {title}
      </h3>
      {note ? <p className="text-muted-foreground text-sm">{note}</p> : null}
      {children}
    </div>
  );
}

/** The frame of one section page. */
export function Page({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 gap-10">{children}</div>;
}

/** Items in a wrapping row. */
export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-2 ${className ?? ""}`}>{children}</div>
  );
}

/** Items in a grid that stays inside a 360px page. */
export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 gap-4 sm:grid-cols-2">{children}</div>;
}

const paths = {
  plus: "M12 5v14M5 12h14",
  star: "M12 3l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.8 6.1 21l1.2-6.5L2.5 9.9 9.1 9z",
  check: "M20 6 9 17l-5-5",
  info: "M12 16v-4M12 8h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z",
  bold: "M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z",
  italic: "M19 4h-9M14 20H5M15 4 9 20",
  underline: "M6 4v6a6 6 0 0 0 12 0V4M4 20h16",
  mail: "M4 4h16v16H4zM4 7l8 6 8-6",
  file: "M14 2H6v20h12V8zM14 2v6h6",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  home: "M3 11l9-8 9 8M5 10v10h14V10",
} as const;

export type GlyphName = keyof typeof paths;

/** A decorative icon. The element that holds it must carry the accessible name. */
export function Glyph({ name }: { name: GlyphName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export const longText =
  "Supercalifragilisticexpialidocious configuration for the international administration of extraordinarily long labels";

/** A tiny inline picture, so that no demo needs the network. */
export const pictureUrl = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#6366f1"/><circle cx="32" cy="26" r="12" fill="#e0e7ff"/><rect x="12" y="42" width="40" height="22" rx="11" fill="#e0e7ff"/></svg>',
)}`;
