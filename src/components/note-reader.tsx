import type { ReactNode } from "react";
import { FocusButton, PrintButton } from "@/components/article-actions";
import { DocView } from "@/components/doc-view/doc-view";
import { DocViewButton } from "@/components/doc-view/doc-view-button";
import { FocusMode } from "@/components/focus-mode";
import { HighlightCount } from "@/components/highlight-count";
import { HighlightTools } from "@/components/highlight-tools";
import { Markdown } from "@/components/markdown";
import { ReadingPrefsMenu } from "@/components/reading-prefs-menu";
import { ReadingTools } from "@/components/reading-tools";
import { TagChip } from "@/components/tag-chip";
import { TextSizeControl } from "@/components/text-size-control";
import { TocNav } from "@/components/toc-nav";
import type { Highlight } from "@/lib/highlights";
import { formatDate, readingMinutes } from "@/lib/text";
import { extractToc } from "@/lib/toc";

/** Used by the shared page and the owner's reading page, so both read the same way. It must not read cookies or headers: the shared page is cached, and one read would make it dynamic. `md` comes with [[links]] already resolved by the caller. */
export function NoteReader({
  storageKey,
  note,
  md,
  badge,
  actions,
  tags = [],
  tagHref,
  highlights,
  kicker,
  after,
}: {
  /** Where this browser remembers the reading position and the highlights of the note (any string that is the same every time). */
  storageKey: string;
  note: { title: string; updated_at: string; content_md: string };
  md: string;
  badge: ReactNode;
  /** Extra buttons before the reading tools (hidden in focus mode and when printing). */
  actions?: ReactNode;
  tags?: string[];
  /** Makes each tag a link (the owner's page: your posts with that tag). The shared page has no tag at all. */
  tagHref?: (tag: string) => string;
  /** Keep the highlights in the database, for this note (the owner's page). Without it they stay in the reader's browser. */
  highlights?: { noteId: string; initial: Highlight[] };
  kicker?: ReactNode;
  /** Under the text, inside the article (the owner's page puts the series here). Hidden in focus mode and when printing by what it renders. */
  after?: ReactNode;
}) {
  const toc = extractToc(md);

  return (
    <div id="note-layout" className="xl:grid xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-8 2xl:grid-cols-[minmax(0,56rem)_16rem] 2xl:justify-center print:block">
      <FocusMode />
      <DocView key={storageKey} articleId="note-article" />
      <ReadingTools slug={storageKey} articleId="note-article" />
      <HighlightTools slug={storageKey} title={note.title} articleId="note-article" sync={highlights} />
      <article id="note-article" className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-10">
        <header className="space-y-4 border-b border-border pb-6">
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <TagChip key={t} tag={t} href={tagHref?.(t)} />
              ))}
            </div>
          )}
          {kicker}
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-fg sm:text-4xl">{note.title}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-meta text-fg-muted">
            {badge}
            <time dateTime={note.updated_at}>Updated {formatDate(note.updated_at)}</time>
            <span>{readingMinutes(note.content_md)} min read</span>
            <HighlightCount initial={highlights?.initial} />
            <div className="ml-auto flex flex-wrap items-center gap-1 sm:gap-2 print:hidden max-sm:ml-0 max-sm:w-full">
              {actions && (
                <div data-focus-hide className="flex flex-wrap items-center gap-1 sm:gap-2">
                  {actions}
                </div>
              )}
              <DocViewButton />
              <FocusButton />
              <PrintButton />
              <span aria-hidden className="mx-1 h-5 w-px bg-border max-sm:hidden" />
              <ReadingPrefsMenu />
              <TextSizeControl />
            </div>
          </div>
        </header>

        {toc.length >= 3 && (
          <details data-focus-hide className="mt-6 rounded-xl bg-surface-2 p-4 xl:hidden print:hidden">
            <summary className="cursor-pointer py-1 text-meta font-semibold text-fg">Contents</summary>
            <div className="mt-3">
              <TocNav items={toc} />
            </div>
          </details>
        )}

        <Markdown className="read-scale mt-8">{md}</Markdown>
        {after}
      </article>

      {toc.length >= 3 && (
        <aside data-focus-hide className="hidden xl:block print:hidden">
          <nav aria-label="Contents" className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-border bg-surface p-5">
            <p className="mb-3 text-label font-semibold uppercase tracking-wide text-fg-muted">Contents</p>
            <TocNav items={toc} follow />
          </nav>
        </aside>
      )}
    </div>
  );
}
