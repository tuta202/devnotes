"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { keepOnScreen } from "@/lib/keep-on-screen";
import { noteToPlainText } from "@/lib/note-markdown";
import { countHighlights, type Highlight, type HighlightCounts } from "@/lib/highlights";

/** One line of the list: a highlight in the article, in reading order. `found` is false for a note whose passage is no longer in the article. */
export type SummaryRow = { id: string; quote: string; note?: string; found: boolean };
type Actions = { jump: (id: string) => void; remove: (id: string) => void; highlight: () => void };

// What HighlightTools last announced. It paints before this component has subscribed, so the value is kept, not only sent.
let live: SummaryRow[] | null = null;
let actions: Actions | null = null;
const listeners = new Set<() => void>();

/** HighlightTools calls this after it paints, so the header follows every highlight, note and removal (null when it goes away). */
export function announceRows(rows: SummaryRow[] | null) {
  if (live === rows || JSON.stringify(live) === JSON.stringify(rows)) return;
  live = rows;
  listeners.forEach((l) => l());
}

/** What the list's buttons do: scroll to a highlight, remove one that has lost its passage. */
export function registerActions(next: Actions | null) {
  actions = next;
}

/** Highlights the selected words, for a button that is not beside them (the doc view's ribbon). */
export const highlightSelection = () => actions?.highlight();

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * "3 highlights · 2 with notes" in the article's header; pressed, it lists them in reading order and takes the reader to the one they pick.
 * With `initial` (the owner's page) the count is there from the first paint; on the shared page the highlights live in this browser, so it
 * appears when HighlightTools has found them in the text. Shows nothing while there are none.
 */
export function HighlightCount({ initial }: { initial?: Highlight[] }) {
  const fromServer = useMemo(() => (initial ? countHighlights(initial) : null), [initial]);
  const rows = useSyncExternalStore(subscribe, () => live, () => null);
  const counts: HighlightCounts | null = rows ? { total: rows.length, noted: rows.filter((r) => r.note).length } : fromServer;
  const [open, setOpen] = useState(false);
  const [onlyNotes, setOnlyNotes] = useState(false);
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

  if (!counts || counts.total === 0) return null;
  const label = (
    <>
      {plural(counts.total, "highlight")}
      {counts.noted > 0 && <> · {counts.noted} with {counts.noted === 1 ? "a note" : "notes"}</>}
    </>
  );
  // Until HighlightTools has found them in the text there is nothing to jump to.
  if (!rows) return <span data-focus-hide className="print:hidden">{label}</span>;

  const only = onlyNotes && counts.noted > 0;
  const shown = only ? rows.filter((r) => r.note) : rows;
  return (
    <div ref={root} data-focus-hide className="relative print:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Show where they are"
        className="underline decoration-dotted underline-offset-4 transition-colors hover:text-fg"
      >
        {label}
      </button>
      {open && (
        <div ref={keepOnScreen} role="dialog" aria-label="Highlights in this post" className="z-50 rounded-xl border border-border bg-surface p-3 shadow-lg max-sm:fixed max-sm:inset-x-4 max-sm:bottom-4 sm:absolute sm:left-0 sm:top-full sm:mt-2 sm:w-96">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">In this post</p>
            {counts.noted > 0 && (
              <button
                type="button"
                aria-pressed={only}
                onClick={() => setOnlyNotes(!only)}
                className={cn("h-7 rounded-md px-2.5 text-label font-semibold transition-colors", only ? "bg-brand text-on-brand" : "bg-surface-2 text-fg-muted hover:text-fg")}
              >
                Only notes
              </button>
            )}
          </div>
          <ul className="max-h-[50dvh] space-y-1 overflow-y-auto sm:max-h-80">
            {shown.map((r) => (
              <li key={r.id} className={cn("rounded-lg border-l-2", r.note ? "border-brand" : "border-transparent")}>
                {r.found ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      actions?.jump(r.id);
                    }}
                    className="block w-full rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="line-clamp-1 text-meta font-medium text-fg">{r.quote}</span>
                    {r.note && <span className="mt-0.5 line-clamp-2 whitespace-pre-line text-meta text-fg-muted">{noteToPlainText(r.note)}</span>}
                  </button>
                ) : (
                  <div className="px-2.5 py-1.5">
                    <span className="line-clamp-1 text-meta font-medium text-fg">{r.quote}</span>
                    {r.note && <span className="mt-0.5 line-clamp-2 whitespace-pre-line text-meta text-fg-muted">{noteToPlainText(r.note)}</span>}
                    <span className="mt-1 flex items-center gap-3 text-label text-fg-muted">
                      This passage is no longer in the post.
                      <button type="button" onClick={() => actions?.remove(r.id)} className="font-semibold text-danger-fg underline-offset-2 hover:underline">
                        Remove
                      </button>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
