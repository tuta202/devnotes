"use client";

import { useEffect } from "react";
import { IconClose } from "@/components/ui/icons";
import { setFocusMode, toggleFocusMode, useFocusMode } from "@/lib/use-focus-mode";

/**
 * Keyboard (F toggles, Esc leaves) and the way out for focus mode, which hides everything but the article (see globals.css).
 * Rendered by the article page, so leaving the page always leaves focus mode too.
 */
export function FocusMode() {
  const on = useFocusMode();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if ((e.target as Element | null)?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "Escape") setFocusMode(false);
      else if (e.key === "f" || e.key === "F") toggleFocusMode();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      setFocusMode(false);
    };
  }, []);

  if (!on) return null;
  return (
    <button
      type="button"
      onClick={() => setFocusMode(false)}
      className="fixed right-3 top-3 z-50 flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-label font-medium text-fg-muted opacity-60 shadow-sm transition-opacity hover:text-fg hover:opacity-100 focus-visible:opacity-100 print:hidden"
    >
      <IconClose className="size-3.5" />
      Exit focus <kbd className="hidden font-sans text-fg-subtle sm:inline">Esc</kbd>
    </button>
  );
}
