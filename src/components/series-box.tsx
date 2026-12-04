import Link from "next/link";
import { cn } from "@/lib/cn";
import type { SeriesNote } from "@/lib/notes";

/** "Post 2/5" box with the whole series; the current note is marked. */
export function SeriesBox({ seriesSlug, title, notes, currentSlug }: { seriesSlug: string; title: string; notes: SeriesNote[]; currentSlug: string }) {
  const position = notes.findIndex((n) => n.slug === currentSlug) + 1;
  return (
    <aside data-focus-hide className="mt-6 rounded-xl bg-surface-2 p-4" aria-label={`Series ${title}`}>
      <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">
        Series{position > 0 && <span className="font-medium normal-case tracking-normal"> · post {position}/{notes.length}</span>}
      </p>
      <p className="mt-1 text-card font-semibold text-fg">
        <Link href={`/series/${seriesSlug}`} className="hover:underline">
          {title}
        </Link>
      </p>
      <ol className="mt-3 space-y-1 text-meta">
        {notes.map((n, i) => (
          <li key={n.slug} className="flex gap-2">
            <span className="w-5 shrink-0 text-right text-fg-subtle">{i + 1}.</span>
            {n.slug === currentSlug ? (
              <span aria-current="page" className="font-semibold text-fg">
                {n.title}
              </span>
            ) : (
              <Link href={`/p/${n.slug}`} className={cn("text-fg-muted hover:text-fg hover:underline")}>
                {n.title}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** Previous / next note of the series, under the article. */
export function SeriesPager({ notes, currentSlug }: { notes: SeriesNote[]; currentSlug: string }) {
  const i = notes.findIndex((n) => n.slug === currentSlug);
  if (i < 0) return null;
  const prev = notes[i - 1];
  const next = notes[i + 1];
  if (!prev && !next) return null;
  const cell = "block rounded-xl border border-border p-4 transition-colors hover:border-fg-subtle";
  return (
    <nav data-focus-hide aria-label="Previous and next posts in the series" className="mt-10 grid gap-3 border-t border-border pt-6 sm:grid-cols-2 print:hidden">
      {prev ? (
        <Link href={`/p/${prev.slug}`} className={cell}>
          <span className="block text-label text-fg-muted">← Previous</span>
          <span className="block font-semibold text-fg">{prev.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link href={`/p/${next.slug}`} className={cn(cell, "sm:text-right")}>
          <span className="block text-label text-fg-muted">Next →</span>
          <span className="block font-semibold text-fg">{next.title}</span>
        </Link>
      )}
    </nav>
  );
}
