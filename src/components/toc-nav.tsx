"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { TocItem } from "@/lib/toc";

/** Distance from the top of the window (sticky header included) at which a heading counts as "being read". */
const OFFSET = 110;

/**
 * Table of contents that highlights the section being read. The same list is used in the sidebar (`follow`: the
 * sidebar scrolls so the active entry stays visible) and in the collapsed mobile block.
 */
export function TocNav({ items, follow = false }: { items: TocItem[]; follow?: boolean }) {
  const [active, setActive] = useState<string | null>(null);
  const box = useRef<HTMLOListElement>(null);
  const scroller = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let frame = 0;
    function update() {
      frame = 0;
      let current: string | null = null;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= OFFSET) current = item.id;
        else break;
      }
      setActive((prev) => (prev === current ? prev : current));
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);

  // In the sidebar, keep the active entry inside the visible part of the list (long contents scroll on their own).
  useEffect(() => {
    if (!follow || !active || !box.current) return;
    const nav = (scroller.current ??= box.current.closest("nav"));
    const link = box.current.querySelector<HTMLElement>(`a[data-id="${CSS.escape(active)}"]`);
    if (!nav || !link) return;
    const top = link.offsetTop;
    if (top < nav.scrollTop + 48 || top + link.offsetHeight > nav.scrollTop + nav.clientHeight - 48) {
      nav.scrollTo({ top: top - nav.clientHeight / 2, behavior: "smooth" });
    }
  }, [active, follow]);

  return (
    <ol ref={box} className="text-meta">
      {items.map((h, i) => {
        const on = h.id === active;
        return h.level === 3 ? (
          <li key={h.id} className={cn("ml-1 border-l pl-3 text-label leading-snug", on ? "border-brand" : "border-border")}>
            <a
              href={`#${h.id}`}
              data-id={h.id}
              aria-current={on ? "location" : undefined}
              className={cn("block py-1 hover:text-fg", on ? "font-medium text-fg" : "text-fg-muted")}
            >
              {h.text}
            </a>
          </li>
        ) : (
          <li key={h.id} className={i === 0 ? undefined : "mt-2"}>
            <a
              href={`#${h.id}`}
              data-id={h.id}
              aria-current={on ? "location" : undefined}
              className={cn(
                "-mx-2 block rounded-md px-2 py-1 font-semibold leading-snug text-fg hover:text-brand",
                on && "bg-brand-subtle text-brand-fg",
              )}
            >
              {h.text}
            </a>
          </li>
        );
      })}
    </ol>
  );
}
