"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { DEFAULT_READ_PREFS, FONTS, LEADINGS, WIDTHS, isDefaultReadPrefs, type ReadPrefs } from "@/lib/reading-prefs";
import { toggleFocusMode } from "@/lib/use-focus-mode";
import { setReadPrefs, updateReadPrefs, useReadPrefs } from "@/lib/use-reading-prefs";

const GROUPS: { key: keyof ReadPrefs; label: string; options: readonly string[]; names: Record<string, string> }[] = [
  { key: "font", label: "Font", options: FONTS, names: { sans: "Sans", serif: "Serif" } },
  { key: "width", label: "Width", options: WIDTHS, names: { normal: "Normal", narrow: "Narrow" } },
  { key: "leading", label: "Line spacing", options: LEADINGS, names: { normal: "Normal", relaxed: "Relaxed" } },
];

/** "Aa" button with a small panel: font, column width and line spacing of the article. Kept on this device (text size has its own A− / A+). */
export function ReadingPrefsMenu({ className }: { className?: string }) {
  const prefs = useReadPrefs();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Reading preferences"
        title="Reading preferences"
        className={cn("flex h-8 items-center rounded-lg border bg-surface px-2.5 text-label font-semibold transition-colors hover:bg-surface-2 hover:text-fg", isDefaultReadPrefs(prefs) ? "border-border text-fg-muted" : "border-brand text-fg")}
      >
        Aa
      </button>
      {open && (
        <div role="dialog" aria-label="Reading preferences" className="absolute right-0 top-full z-50 mt-2 w-64 space-y-3 rounded-xl border border-border bg-surface p-3 shadow-lg">
          {GROUPS.map((g) => (
            <div key={g.key} role="radiogroup" aria-label={g.label}>
              <p className="mb-1 text-label font-semibold text-fg-muted">{g.label}</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1">
                {g.options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={prefs[g.key] === o}
                    onClick={() => updateReadPrefs({ [g.key]: o })}
                    className={cn("h-8 rounded-md text-meta font-medium transition-colors", prefs[g.key] === o ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg")}
                  >
                    {g.names[o]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              toggleFocusMode();
            }}
            className="flex h-9 w-full items-center justify-between rounded-lg bg-surface-2 px-3 text-meta font-medium text-fg hover:bg-border"
          >
            Focus mode <kbd className="font-sans text-label text-fg-subtle">F</kbd>
          </button>
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => setReadPrefs(DEFAULT_READ_PREFS)} disabled={isDefaultReadPrefs(prefs)} className="text-meta font-medium text-fg-muted underline-offset-2 hover:text-fg hover:underline disabled:pointer-events-none disabled:opacity-40">
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                // let the panel close before the print dialog freezes the page
                setTimeout(() => window.print(), 50);
              }}
              className="text-meta font-medium text-fg-muted underline-offset-2 hover:text-fg hover:underline"
            >
              Print / save as PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
