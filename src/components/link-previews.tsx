"use client";

import { useEffect, useRef, useState } from "react";

export type Preview = { title: string; excerpt: string; tags: string[] };
type Shown = { slug: string; left: number; top: number; above: boolean };

const CARD_WIDTH = 320;
const SHOW_DELAY_MS = 350;
const HIDE_DELAY_MS = 150;

/**
 * Hover (or keyboard focus) on a link to another note in the article shows a small card with its title and summary, like the
 * link previews of Wikipedia and Obsidian. Only for devices with a real pointer: on a phone a tap just follows the link.
 * `previews` is keyed by slug and holds only the notes this article links to.
 */
export function LinkPreviews({ articleId, previews }: { articleId: string; previews: Record<string, Preview> }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const article = document.getElementById(articleId);
    if (!article || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const slugOf = (el: EventTarget | null): { a: HTMLAnchorElement; slug: string } | null => {
      const a = el instanceof Element ? el.closest("a") : null;
      const m = a && /^\/p\/([^/?#]+)/.exec(a.getAttribute("href") ?? "");
      if (!a || !m || !article.querySelector(".prose")?.contains(a) || !previews[m[1]]) return null;
      return { a, slug: m[1] };
    };
    const open = (a: HTMLAnchorElement, slug: string) => {
      clearTimeout(hideTimer.current);
      clearTimeout(showTimer.current);
      showTimer.current = setTimeout(() => {
        const r = a.getBoundingClientRect();
        const above = r.bottom + 160 > window.innerHeight && r.top > 180;
        setShown({ slug, above, left: Math.max(8, Math.min(r.left, window.innerWidth - CARD_WIDTH - 8)), top: above ? r.top - 8 : r.bottom + 8 });
      }, SHOW_DELAY_MS);
    };
    const close = () => {
      clearTimeout(showTimer.current);
      hideTimer.current = setTimeout(() => setShown(null), HIDE_DELAY_MS);
    };

    const onOver = (e: Event) => {
      const hit = slugOf(e.target);
      if (hit) open(hit.a, hit.slug);
    };
    const onOut = (e: Event) => slugOf(e.target) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShown(null);
    const hide = () => setShown(null);
    article.addEventListener("mouseover", onOver);
    article.addEventListener("mouseout", onOut);
    article.addEventListener("focusin", onOver);
    article.addEventListener("focusout", onOut);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, { passive: true });
    return () => {
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
      article.removeEventListener("mouseover", onOver);
      article.removeEventListener("mouseout", onOut);
      article.removeEventListener("focusin", onOver);
      article.removeEventListener("focusout", onOut);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide);
    };
  }, [articleId, previews]);

  const p = shown ? previews[shown.slug] : null;
  if (!shown || !p) return null;
  return (
    <div
      role="tooltip"
      onMouseEnter={() => clearTimeout(hideTimer.current)}
      onMouseLeave={() => setShown(null)}
      style={{ position: "fixed", left: shown.left, top: shown.top, width: CARD_WIDTH, transform: shown.above ? "translateY(-100%)" : undefined }}
      className="z-50 rounded-xl border border-border bg-surface p-4 shadow-lg"
    >
      <p className="font-semibold leading-snug text-fg">{p.title}</p>
      {p.excerpt && <p className="mt-1.5 line-clamp-4 text-meta text-fg-muted">{p.excerpt}</p>}
      {p.tags.length > 0 && <p className="mt-2 text-label text-fg-subtle">{p.tags.map((t) => `#${t}`).join("  ")}</p>}
    </div>
  );
}
