"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconBookmark, IconClose } from "@/components/ui/icons";
import { listHighlightDocs, loadHighlightDoc, storeHighlightDoc } from "@/lib/highlight-storage";
import { highlightsToMarkdown, removeHighlights, type HighlightDoc } from "@/lib/highlights";
import { readPosition } from "@/lib/read-progress";
import { removeSavedNote, useSavedList } from "@/lib/use-saved";
import { formatDate } from "@/lib/text";

type Docs = { slug: string; doc: HighlightDoc }[];

const card = "rounded-2xl border border-border bg-surface p-4 sm:p-5";

/** Reading list + highlights of this device. Both live in localStorage, so they are read after the page has loaded. */
export function SavedList() {
  const saved = useSavedList();
  const [docs, setDocs] = useState<Docs | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    // localStorage only exists in the browser: read it once the page is on screen (and again when another tab changes it).
    const load = () => {
      setDocs(listHighlightDocs());
      setProgress(Object.fromEntries(saved.flatMap((s) => (readPosition(s.slug) === null ? [] : [[s.slug, readPosition(s.slug) as number]]))));
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, [saved]);

  function removeHighlight(slug: string, id: string) {
    const doc = loadHighlightDoc(slug);
    storeHighlightDoc(slug, { ...doc, items: removeHighlights(doc.items, [id]) });
    setDocs(listHighlightDocs());
  }

  async function copy(slug: string, doc: HighlightDoc) {
    try {
      await navigator.clipboard.writeText(highlightsToMarkdown(doc.title, slug, doc.items));
      setCopied(slug);
      setTimeout(() => setCopied((c) => (c === slug ? null : c)), 1800);
    } catch {
      /* clipboard not available: nothing to do */
    }
  }

  const empty = saved.length === 0 && docs !== null && docs.length === 0;

  return (
    <div className="space-y-10">
      {empty && (
        <div className={`${card} text-center text-fg-muted`}>
          <IconBookmark className="mx-auto mb-3 size-6" />
          <p className="font-medium text-fg">Nothing saved yet</p>
          <p className="mt-1 text-meta">Use the bookmark on a post to keep it here, and select text in a post to highlight it.</p>
        </div>
      )}

      {saved.length > 0 && (
        <section aria-labelledby="reading-list">
          <h2 id="reading-list" className="mb-3 text-label font-semibold uppercase tracking-wide text-fg-muted">
            Reading list ({saved.length})
          </h2>
          <ul className="space-y-2">
            {saved.map((s) => (
              <li key={s.slug} className={`${card} flex items-center gap-3`}>
                <div className="min-w-0 flex-1">
                  <Link href={`/p/${s.slug}`} className="font-semibold text-fg hover:underline">
                    {s.title || s.slug}
                  </Link>
                  <p className="mt-0.5 text-label text-fg-muted">
                    Saved {formatDate(new Date(s.t).toISOString())}
                    {progress[s.slug] !== undefined && ` · ${Math.round(progress[s.slug] * 100)}% read`}
                  </p>
                  {progress[s.slug] !== undefined && (
                    <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full bg-brand" style={{ width: `${Math.round(progress[s.slug] * 100)}%` }} />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeSavedNote(s.slug)}
                  aria-label={`Remove “${s.title || s.slug}” from saved`}
                  title="Remove"
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  <IconClose className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {docs && docs.length > 0 && (
        <section aria-labelledby="highlights">
          <h2 id="highlights" className="mb-3 text-label font-semibold uppercase tracking-wide text-fg-muted">
            Highlights
          </h2>
          <div className="space-y-4">
            {docs.map(({ slug, doc }) => (
              <article key={slug} className={card}>
                <div className="mb-3 flex items-start gap-3">
                  <Link href={`/p/${slug}`} className="min-w-0 flex-1 font-semibold text-fg hover:underline">
                    {doc.title || slug}
                  </Link>
                  <button type="button" onClick={() => copy(slug, doc)} className="h-8 shrink-0 rounded-lg border border-border px-2.5 text-label font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                    {copied === slug ? "Copied" : "Copy as Markdown"}
                  </button>
                </div>
                <ul className="space-y-3">
                  {doc.items.map((h) => (
                    <li key={h.id} className="group flex items-start gap-2">
                      <blockquote className="min-w-0 flex-1 whitespace-pre-line border-l-4 border-warning pl-3 text-meta text-fg">{h.quote}</blockquote>
                      <button
                        type="button"
                        onClick={() => removeHighlight(slug, h.id)}
                        aria-label="Remove this highlight"
                        title="Remove"
                        className="flex size-7 shrink-0 items-center justify-center rounded-md text-fg-subtle hover:bg-surface-2 hover:text-fg"
                      >
                        <IconClose className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      )}

      <p className="text-label text-fg-subtle">Your reading list and highlights are stored in this browser only: they are not synced to other devices and clearing site data removes them.</p>
    </div>
  );
}
