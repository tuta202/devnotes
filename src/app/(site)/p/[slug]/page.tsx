import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/markdown";
import { TextSizeControl } from "@/components/text-size-control";
import { Badge } from "@/components/ui/badge";
import { FocusButton, PrintButton } from "@/components/article-actions";
import { FocusMode } from "@/components/focus-mode";
import { HighlightTools } from "@/components/highlight-tools";
import { ReadingPrefsMenu } from "@/components/reading-prefs-menu";
import { ReadingTools } from "@/components/reading-tools";
import { TocNav } from "@/components/toc-nav";
import { getPublicNote } from "@/lib/notes";
import { formatDate, readingMinutes } from "@/lib/text";
import { extractToc } from "@/lib/toc";
import { resolveWikilinks } from "@/lib/wikilinks";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

// A note shared by link is rendered on the first visit and then cached. Nothing is built ahead (a note can be shared or unshared at any time),
// but this empty list is what makes Next cache a page for a slug it has never heard of.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const note = await getPublicNote(slug);
  if (!note) return { title: "Note not found", robots: { index: false, follow: false } };
  return {
    title: note.title,
    description: note.excerpt || undefined,
    // For the people who have the link, not for search engines.
    robots: { index: false, follow: false },
    openGraph: { type: "article", title: note.title, description: note.excerpt || undefined, modifiedTime: note.updated_at },
    twitter: { card: "summary_large_image", title: note.title, description: note.excerpt || undefined },
  };
}

export default async function SharedNotePage({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const note = await getPublicNote(slug);
  if (!note) notFound();

  // [[links]] to other notes show as plain text: the other notes are not shared, and a visitor must not learn their titles by a link.
  const md = resolveWikilinks(note.content_md, []);
  const toc = extractToc(md);

  return (
    <div id="note-layout" className="xl:grid xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-8 2xl:grid-cols-[minmax(0,56rem)_16rem] 2xl:justify-center print:block">
      <FocusMode />
      <ReadingTools slug={note.slug} articleId="note-article" />
      <HighlightTools slug={note.slug} title={note.title} articleId="note-article" />
      <article id="note-article" className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-10">
        <header className="space-y-4 border-b border-border pb-6">
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-fg sm:text-4xl">{note.title}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-meta text-fg-muted">
            <Badge tone="warning">Shared with a link</Badge>
            <time dateTime={note.updated_at}>Updated {formatDate(note.updated_at)}</time>
            <span>{readingMinutes(note.content_md)} min read</span>
            <div className="ml-auto flex items-center gap-2 print:hidden">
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
            <summary className="cursor-pointer text-meta font-semibold text-fg">Contents</summary>
            <div className="mt-3">
              <TocNav items={toc} />
            </div>
          </details>
        )}

        <Markdown className="read-scale mt-8">{md}</Markdown>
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
