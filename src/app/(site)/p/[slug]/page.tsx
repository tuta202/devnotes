import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/markdown";
import { TagChip } from "@/components/tag-chip";
import { TextSizeControl } from "@/components/text-size-control";
import { Badge } from "@/components/ui/badge";
import { IconArrowLeft } from "@/components/ui/icons";
import { LinkPreviews } from "@/components/link-previews";
import { FocusButton, PrintButton } from "@/components/article-actions";
import { FocusMode } from "@/components/focus-mode";
import { HighlightTools } from "@/components/highlight-tools";
import { ReadingPrefsMenu } from "@/components/reading-prefs-menu";
import { ReadingTools } from "@/components/reading-tools";
import { RelatedPosts } from "@/components/related-posts";
import { SaveButton } from "@/components/save-button";
import { SeriesBox, SeriesPager } from "@/components/series-box";
import { TocNav } from "@/components/toc-nav";
import { getNotePreviews, getPublicNote, getSeries, listBacklinks, listNoteIndex, listPublishedSlugs, listRelatedNotes } from "@/lib/notes";
import { internalNoteSlugs } from "@/lib/related";
import { formatDate, readingMinutes } from "@/lib/text";
import { SITE_AUTHOR, SITE_NAME, SITE_URL } from "@/lib/site";
import { extractToc } from "@/lib/toc";
import { resolveWikilinks } from "@/lib/wikilinks";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

// Published notes are built ahead; anything else (a new note, an unlisted one) is rendered on the first visit and then cached.
export async function generateStaticParams() {
  try {
    return (await listPublishedSlugs()).map(({ slug }) => ({ slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const note = await getPublicNote(slug);
  if (!note) return { title: "Post not found" };
  return {
    title: note.title,
    description: note.excerpt || undefined,
    authors: [{ name: SITE_AUTHOR }],
    alternates: { canonical: `/p/${note.slug}` },
    // An unlisted note is for people who have the link, not for search engines.
    robots: note.status === "unlisted" ? { index: false, follow: false } : undefined,
    openGraph: { type: "article", title: note.title, description: note.excerpt || undefined, publishedTime: note.published_at ?? undefined, modifiedTime: note.updated_at, authors: [SITE_AUTHOR], tags: note.tags },
    twitter: { card: "summary_large_image", title: note.title, description: note.excerpt || undefined },
  };
}

export default async function NotePage({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const note = await getPublicNote(slug);
  if (!note) notFound();

  // [[links]] to other notes become real links; the table of contents is built from the same text that is rendered.
  const [index, series, backlinks] = await Promise.all([
    listNoteIndex(),
    note.series_slug ? getSeries(note.series_slug) : Promise.resolve([]),
    note.status === "published" ? listBacklinks({ slug: note.slug, title: note.title }) : Promise.resolve([]),
  ]);
  const md = resolveWikilinks(note.content_md, index);
  const toc = extractToc(md);
  const inSeries = series.some((n) => n.slug === note.slug);
  // "Keep reading" skips what the page already points at (the rest of the series, the notes that mention this one).
  const [related, previews] = await Promise.all([
    note.status === "published" ? listRelatedNotes(note, { exclude: [...series.map((n) => n.slug), ...backlinks.map((b) => b.slug)] }) : Promise.resolve([]),
    getNotePreviews(internalNoteSlugs(md).filter((s) => s !== note.slug)),
  ]);

  const jsonLd =
    note.status === "published"
      ? {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: note.title,
          description: note.excerpt || undefined,
          datePublished: note.published_at ?? undefined,
          dateModified: note.updated_at,
          keywords: note.tags.join(", ") || undefined,
          inLanguage: "vi",
          mainEntityOfPage: `${SITE_URL}/p/${note.slug}`,
          author: { "@type": "Person", name: SITE_AUTHOR },
          publisher: { "@type": "Organization", name: SITE_NAME },
        }
      : null;
  return (
    <div id="note-layout" className="xl:grid xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-8 2xl:grid-cols-[minmax(0,56rem)_16rem] 2xl:justify-center print:block">
      <FocusMode />
      <ReadingTools slug={note.slug} articleId="note-article" />
      <LinkPreviews articleId="note-article" previews={previews} />
      <HighlightTools slug={note.slug} title={note.title} articleId="note-article" />
      <article id="note-article" className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-10">
        <Link href="/" data-focus-hide className="mb-6 inline-flex items-center gap-1.5 print:hidden text-meta font-medium text-fg-muted hover:text-fg">
          <IconArrowLeft className="size-4" /> All posts
        </Link>

        <header className="space-y-4 border-b border-border pb-6">
          {note.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {note.tags.map((t) => (
                <TagChip key={t} tag={t} />
              ))}
            </div>
          )}
          <p className="hidden text-meta text-fg-muted print:block">{`${SITE_URL}/p/${note.slug}`}</p>
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-fg sm:text-4xl">{note.title}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-meta text-fg-muted">
            {note.status === "unlisted" && <Badge tone="warning">Anyone with the link</Badge>}
            <span className="font-medium text-fg">{SITE_AUTHOR}</span>
            {note.published_at && <time dateTime={note.published_at}>{formatDate(note.published_at)}</time>}
            <span>{readingMinutes(note.content_md)} min read</span>
            {note.published_at && formatDate(note.updated_at) !== formatDate(note.published_at) && <span>Updated {formatDate(note.updated_at)}</span>}
            <div className="ml-auto flex items-center gap-2 print:hidden">
              <SaveButton slug={note.slug} title={note.title} />
              <FocusButton />
              <PrintButton />
              <span aria-hidden className="mx-1 h-5 w-px bg-border max-sm:hidden" />
              <ReadingPrefsMenu />
              <TextSizeControl />
            </div>
          </div>
        </header>

        {inSeries && note.series_slug && note.series_title && <SeriesBox seriesSlug={note.series_slug} title={note.series_title} notes={series} currentSlug={note.slug} />}

        {toc.length >= 3 && (
          <details data-focus-hide className="mt-6 rounded-xl bg-surface-2 p-4 xl:hidden print:hidden">
            <summary className="cursor-pointer text-meta font-semibold text-fg">Contents</summary>
            <div className="mt-3">
              <TocNav items={toc} />
            </div>
          </details>
        )}

        <Markdown className="read-scale mt-8">{md}</Markdown>

        {inSeries && <SeriesPager notes={series} currentSlug={note.slug} />}

        {backlinks.length > 0 && (
          <section data-focus-hide aria-labelledby="backlinks" className="mt-10 border-t border-border pt-6 print:hidden">
            <h2 id="backlinks" className="text-label font-semibold uppercase tracking-wide text-fg-muted">
              Mentioned in
            </h2>
            <ul className="mt-3 space-y-2">
              {backlinks.map((b) => (
                <li key={b.slug}>
                  <Link href={`/p/${b.slug}`} className="font-medium text-fg hover:underline">
                    {b.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <RelatedPosts notes={related} />

        {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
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
