"use client";

import * as React from "react";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { useStoreText } from "@/lib/text";

const DRAG_THRESHOLD_PX = 6;

/**
 * Dependency-free horizontal carousel for product rows.
 *
 * - Touch: the browser's own scrolling, with native momentum and CSS scroll-snap.
 * - Mouse: press and drag. Snapping is switched off while dragging (it would fight the pointer) and back on at release, so the row
 *   settles on the nearest card. A drag never counts as a click on the card underneath.
 * - Desktop arrows page by most of a viewport and disable at the ends; they are real buttons. Edge fades show which side has more.
 * - Keyboard: Tab walks the cards (the browser scrolls the focused one into view), and Left/Right/Home/End scroll while the row
 *   itself has focus.
 * Card widths are fixed by the caller, arrows are overlaid and the scrollbar is hidden, so nothing shifts layout.
 */
export function ProductCarousel({ label, children }: { label: string; children: React.ReactNode }) {
  const { s } = useStoreText();
  const track = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [edges, setEdges] = React.useState({ start: true, end: true });
  const [dragging, setDragging] = React.useState(false);

  const measure = React.useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const left = Math.abs(el.scrollLeft);
    setEdges((prev) => {
      const next = { start: left <= 2, end: left >= max - 2 };
      return prev.start === next.start && prev.end === next.end ? prev : next;
    });
  }, []);

  React.useEffect(() => {
    const el = track.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const page = (direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const sign = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollBy({ left: direction * sign * el.clientWidth * 0.85, behavior: "smooth" });
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const el = event.currentTarget;
    drag.current = { x: event.clientX, left: el.scrollLeft, moved: false };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    if (!state.moved && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
    if (!state.moved) {
      state.moved = true;
      setDragging(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // A pointer that is already gone cannot be captured; the drag still works while it stays over the row.
      }
    }
    event.currentTarget.scrollLeft = state.left - dx;
  };
  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    drag.current = null;
    if (!state?.moved) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
    setDragging(false);
    // The click that follows a drag belongs to the drag, not to the card under the pointer.
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    suppressClick.current = true;
  };
  const suppressClick = React.useRef(false);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const el = event.currentTarget;
    if (event.key === "ArrowRight") page(1);
    else if (event.key === "ArrowLeft") page(-1);
    else if (event.key === "Home") el.scrollTo({ left: 0, behavior: "smooth" });
    else if (event.key === "End") el.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
    else return;
    event.preventDefault();
  };

  const arrow =
    "absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-md transition hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-0 lg:grid";
  return (
    <div className="relative">
      <div
        ref={track}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll container must be focusable for keyboard scrolling
        tabIndex={0}
        onScroll={measure}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onDragStart={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
        className={`no-scrollbar -mx-4 flex gap-3.5 overflow-x-auto overscroll-x-contain px-4 pb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:mx-0 sm:px-0 ${
          dragging ? "cursor-grabbing select-none snap-none" : "snap-x snap-mandatory lg:cursor-grab"
        }`}
        style={{ scrollPaddingInline: "1rem", touchAction: "pan-x pan-y" }}
      >
        {children}
      </div>
      {/* Edge fades say there is more to scroll to; they are decoration and never take a click. */}
      <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 start-0 hidden w-14 bg-gradient-to-r from-surface to-transparent transition-opacity lg:block ${edges.start ? "opacity-0" : "opacity-100"}`} />
      <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 end-0 hidden w-14 bg-gradient-to-l from-surface to-transparent transition-opacity lg:block ${edges.end ? "opacity-0" : "opacity-100"}`} />
      <button type="button" aria-label={s.shell.carouselPrev} disabled={edges.start} onClick={() => page(-1)} className={`${arrow} start-0 -translate-x-1/2 rtl:translate-x-1/2`}>
        <IconChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
      </button>
      <button type="button" aria-label={s.shell.carouselNext} disabled={edges.end} onClick={() => page(1)} className={`${arrow} end-0 translate-x-1/2 rtl:-translate-x-1/2`}>
        <IconChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
      </button>
    </div>
  );
}
