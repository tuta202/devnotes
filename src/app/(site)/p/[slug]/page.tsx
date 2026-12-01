import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/markdown";
import { TagChip } from "@/components/tag-chip";
import { Badge } from "@/components/ui/badge";
import { IconArrowLeft } from "@/components/ui/icons";
import { SeriesBox, SeriesPager } from "@/components/series-box";
import { getPublicNote, getSeries, listBacklinks, listNoteIndex, listPublishedSlugs } from "@/lib/notes";
import { formatDate, readingMinutes } from "@/lib/text";
import { SITE_NAME, SITE_URL } from "@/lib/site";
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
  if (!note) return { title: "Không tìm thấy bài viết" };
  return {
    title: note.title,
    description: note.excerpt || undefined,
    alternates: { canonical: `/p/${note.slug}` },
    // An unlisted note is for people who have the link, not for search engines.
    robots: note.status === "unlisted" ? { index: false, follow: false } : undefined,
    openGraph: { type: "article", title: note.title, description: note.excerpt || undefined, publishedTime: note.published_at ?? undefined, modifiedTime: note.updated_at, tags: note.tags },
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
          publisher: { "@type": "Organization", name: SITE_NAME },
        }
      : null;
  const tocList = (
    <ol className="space-y-1.5 text-meta">
      {toc.map((h) => (
        <li key={h.id} className={h.level === 3 ? "pl-3" : undefined}>
          <a href={`#${h.id}`} className="text-fg-muted hover:text-fg">
            {h.text}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-8">
      <article className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-10">
        <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-meta font-medium text-fg-muted hover:text-fg">
          <IconArrowLeft className="size-4" /> Tất cả bài viết
        </Link>

        <header className="space-y-4 border-b border-border pb-6">
          {note.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {note.tags.map((t) => (
                <TagChip key={t} tag={t} />
              ))}
            </div>
          )}
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-fg sm:text-4xl">{note.title}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-fg-muted">
            {note.status === "unlisted" && <Badge tone="warning">Chỉ ai có link</Badge>}
            {note.published_at && <time dateTime={note.published_at}>{formatDate(note.published_at)}</time>}
            <span>{readingMinutes(note.content_md)} phút đọc</span>
            {note.published_at && formatDate(note.updated_at) !== formatDate(note.published_at) && <span>Cập nhật {formatDate(note.updated_at)}</span>}
          </p>
        </header>

        {inSeries && note.series_slug && note.series_title && <SeriesBox seriesSlug={note.series_slug} title={note.series_title} notes={series} currentSlug={note.slug} />}

        {toc.length >= 3 && (
          <details className="mt-6 rounded-xl bg-surface-2 p-4 xl:hidden">
            <summary className="cursor-pointer text-meta font-semibold text-fg">Mục lục</summary>
            <div className="mt-3">{tocList}</div>
          </details>
        )}

        <Markdown className="mt-8">{md}</Markdown>

        {inSeries && <SeriesPager notes={series} currentSlug={note.slug} />}

        {backlinks.length > 0 && (
          <section aria-labelledby="backlinks" className="mt-10 border-t border-border pt-6">
            <h2 id="backlinks" className="text-label font-semibold uppercase tracking-wide text-fg-muted">
              Được nhắc đến trong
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

        {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      </article>

      {toc.length >= 3 && (
        <aside className="hidden xl:block">
          <nav aria-label="Mục lục" className="sticky top-24 rounded-2xl border border-border bg-surface p-5">
            <p className="mb-3 text-label font-semibold uppercase tracking-wide text-fg-muted">Mục lục</p>
            {tocList}
          </nav>
        </aside>
      )}
    </div>
  );
}
