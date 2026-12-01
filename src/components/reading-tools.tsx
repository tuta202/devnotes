"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconArrowLeft, IconClose } from "@/components/ui/icons";

const KEY = (slug: string) => `devnotes:read:${slug}`;
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
/** Only articles at least this many screens long offer to resume. */
const LONG_SCREENS = 2.5;
/** Positions this close to the start or end are not worth remembering. */
const MIN = 0.05;
const MAX = 0.95;

function readSaved(slug: string): number | null {
  try {
    const raw = localStorage.getItem(KEY(slug));
    if (!raw) return null;
    const { r, t } = JSON.parse(raw) as { r?: unknown; t?: unknown };
    if (typeof r !== "number" || typeof t !== "number" || Date.now() - t > MAX_AGE_MS) {
      localStorage.removeItem(KEY(slug));
      return null;
    }
    return r > MIN && r < MAX ? r : null;
  } catch {
    return null;
  }
}

function save(slug: string, r: number) {
  try {
    if (r > MIN && r < MAX) localStorage.setItem(KEY(slug), JSON.stringify({ r, t: Date.now() }));
    else localStorage.removeItem(KEY(slug));
  } catch {
    /* storage blocked or full: reading still works, the position is just not kept */
  }
}

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Reading aids for one article: a progress bar at the top of the window, a "back to top" button, and (for long
 * articles) the position where this device stopped last time, offered as "Continue reading".
 * `articleId` is the element whose height defines 0–100 %.
 */
export function ReadingTools({ slug, articleId }: { slug: string; articleId: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const [showTop, setShowTop] = useState(false);
  const [resume, setResume] = useState<number | null>(null);
  // While the offer is on screen the stored position must not be overwritten by the reader sitting at the top.
  const pending = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const progress = useCallback((): number => {
    const el = document.getElementById(articleId);
    if (!el) return 0;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    return span <= 0 ? 0 : Math.min(1, Math.max(0, (window.scrollY - top) / span));
  }, [articleId]);

  useEffect(() => {
    let frame = 0;
    function update() {
      frame = 0;
      const p = progress();
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
      setShowTop(window.scrollY > 900);
      if (pending.current) {
        const saved = readSaved(slug);
        if (saved === null || p >= saved - MIN) {
          pending.current = false;
          setResume(null);
        }
        return;
      }
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => save(slug, progress()), 500);
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    // Decide about the offer once the page has settled (the browser may restore the scroll position by itself).
    const start = setTimeout(() => {
      const el = document.getElementById(articleId);
      const saved = readSaved(slug);
      const long = el ? el.offsetHeight > window.innerHeight * LONG_SCREENS : false;
      if (saved !== null && long && !location.hash && progress() < saved - MIN) {
        pending.current = true;
        setResume(saved);
      }
      update();
    }, 400);

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      clearTimeout(start);
      clearTimeout(saveTimer.current);
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [slug, articleId, progress]);

  function goTo(r: number) {
    const el = document.getElementById(articleId);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const y = top + r * Math.max(0, el.offsetHeight - window.innerHeight);
    window.scrollTo({ top: y, behavior: reduceMotion() ? "auto" : "smooth" });
  }

  function continueReading() {
    if (resume === null) return;
    pending.current = false;
    goTo(resume);
    setResume(null);
  }

  function dismiss() {
    pending.current = false;
    setResume(null);
  }

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[3px] bg-transparent">
        <div ref={bar} className="h-full origin-left bg-brand" style={{ transform: "scaleX(0)" }} />
      </div>

      {resume !== null && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-surface p-3 pl-4 text-meta shadow-xl animate-slide-up"
        >
          <p className="min-w-0 flex-1 text-fg">
            Pick up where you left off <span className="text-fg-muted">({Math.round(resume * 100)}%)</span>
          </p>
          <button
            type="button"
            onClick={continueReading}
            className="h-9 shrink-0 rounded-lg bg-brand px-3 font-semibold text-on-brand hover:bg-brand-hover"
          >
            Continue
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-2 hover:text-fg"
          >
            <IconClose className="size-4" />
          </button>
        </div>
      )}

      {showTop && resume === null && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" })}
          aria-label="Back to top"
          className="fixed bottom-4 right-4 z-40 flex size-11 items-center justify-center rounded-full border border-border bg-surface text-fg-muted shadow-lg hover:text-fg animate-fade-in"
        >
          <IconArrowLeft className="size-5 rotate-90" />
        </button>
      )}
    </>
  );
}
