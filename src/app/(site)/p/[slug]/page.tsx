import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { NoteReader } from "@/components/note-reader";
import { getPublicNote } from "@/lib/notes";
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
  return <NoteReader note={note} md={md} badge={<Badge tone="warning">Shared with a link</Badge>} />;
}
