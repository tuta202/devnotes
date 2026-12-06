import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { NoteReader } from "@/components/note-reader";
import { SeriesKicker } from "@/components/series-kicker";
import { getSharedNote } from "@/lib/notes";
import { resolveWikilinks } from "@/lib/wikilinks";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

// A note shared by link is rendered on the first visit and then cached. Nothing is built ahead (a note can be shared or unshared at any time),
// but this empty list is what makes Next cache a page for a token it has never heard of. Stopping to share (or asking for a new link)
// refreshes the cache at once, so an old link does not outlive it.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/p/[token]">): Promise<Metadata> {
  const { token } = await params;
  const note = await getSharedNote(token);
  if (!note) return { title: "Note not found", robots: { index: false, follow: false } };
  return {
    title: note.title,
    description: note.excerpt || undefined,
    // For the people who have the link, not for search engines, and the address (which holds the secret) is not passed on to other sites.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { type: "article", title: note.title, description: note.excerpt || undefined, modifiedTime: note.updated_at },
    twitter: { card: "summary_large_image", title: note.title, description: note.excerpt || undefined },
  };
}

export default async function SharedNotePage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  const note = await getSharedNote(token);
  if (!note) notFound();

  // [[links]] to other notes show as plain text: the other notes are not shared, and a visitor must not learn their titles by a link.
  const md = resolveWikilinks(note.content_md, []);
  // Where the post is in its series, as words only: a link to another post would hand its secret to somebody who was given just this one.
  const kicker = note.series_title && note.series_position && note.series_count ? <SeriesKicker title={note.series_title} position={note.series_position} count={note.series_count} /> : undefined;
  return <NoteReader storageKey={token} note={note} md={md} badge={<Badge tone="warning">Shared with a link</Badge>} kicker={kicker} />;
}
