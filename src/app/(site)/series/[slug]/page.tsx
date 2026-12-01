import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoteCard } from "@/components/note-card";
import { getSeries, listSeries } from "@/lib/notes";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

// Series that exist are built ahead; a new one is rendered on its first visit and then cached.
export async function generateStaticParams() {
  try {
    return (await listSeries()).map(({ series_slug }) => ({ slug: series_slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps<"/series/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const notes = await getSeries(slug);
  return notes[0] ? { title: `Series: ${notes[0].series_title}` } : { title: "Series" };
}

export default async function SeriesPage({ params }: PageProps<"/series/[slug]">) {
  const { slug } = await params;
  const notes = await getSeries(slug);
  if (notes.length === 0) notFound();
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">Series</p>
        <h1 className="text-3xl font-semibold tracking-tight text-fg">{notes[0].series_title}</h1>
        <p className="text-body text-fg-muted">{notes.length} bài, đọc theo thứ tự.</p>
      </header>
      <ol className="grid gap-4">
        {notes.map((n, i) => (
          <li key={n.slug} className="flex gap-3">
            <span className="mt-5 w-6 shrink-0 text-right font-semibold text-fg-subtle">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <NoteCard note={n} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
