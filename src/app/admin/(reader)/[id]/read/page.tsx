import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookmarkButton } from "@/components/bookmark-button";
import { ReadToggle } from "@/components/read-toggle";
import { ShareMenu } from "@/components/share-menu";
import { NoteReader } from "@/components/note-reader";
import { SeriesKicker } from "@/components/series-kicker";
import { SeriesNav } from "@/components/series-nav";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { IconEdit } from "@/components/ui/icons";
import { getAdminSeries, getNoteById, getNoteHighlights, isNoteRead, listOwnNoteIndex } from "@/lib/notes";
import { resolveWikilinks } from "@/lib/wikilinks";
import { orElse } from "@/lib/or-else";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const loadNote = cache(async (id: string) => (UUID.test(id) ? getNoteById(id) : null));

export async function generateMetadata({ params }: PageProps<"/admin/[id]/read">): Promise<Metadata> {
  const { id } = await params;
  const note = await loadNote(id);
  return { title: note?.title ?? "Note not found" };
}

/** A private note has no shared page, so it is read here, with the same tools as a shared note. Somebody else's id is "not found". */
export default async function ReadOwnNotePage({ params }: PageProps<"/admin/[id]/read">) {
  const { id } = await params;
  const [note, index, highlights, read] = await Promise.all([loadNote(id), listOwnNoteIndex(), getNoteHighlights(id).catch(orElse([])), isNoteRead(id).catch(orElse(false))]);
  if (!note) notFound();
  // A post of a series shows its place in it, with the posts before and after (they open for reading, the same way).
  const series = note.series_slug ? await getAdminSeries(note.series_slug).catch(orElse(null)) : null;

  const md = resolveWikilinks(note.content_md, index);
  const shareToken = note.share_token;
  const shared = shareToken !== null;
  const place = series ? series.posts.findIndex((p) => p.id === note.id) : -1;

  return (
    <NoteReader
      storageKey={note.slug}
      note={note}
      md={md}
      tags={note.tags}
      tagHref={(t) => `/admin?tag=${encodeURIComponent(t)}`}
      highlights={{ noteId: note.id, initial: highlights }}
      kicker={series && place >= 0 ? <SeriesKicker title={series.title} position={place + 1} count={series.posts.length} href="#series" /> : undefined}
      after={series && note.series_slug ? <SeriesNav slug={note.series_slug} title={series.title} posts={series.posts} currentId={note.id} /> : undefined}
      badge={shared ? <Badge tone="warning">Anyone with the link</Badge> : <Badge>Private</Badge>}
      actions={
        <>
          <ReadToggle key={note.id} noteId={note.id} title={note.title} read={read} />
          <BookmarkButton noteId={note.id} title={note.title} bookmarked={note.bookmarked_at !== null} label />
          <Link href={`/admin/${note.id}`} title="Edit" className={buttonClass({ variant: "secondary", size: "sm", className: "max-sm:px-2" })}>
            <IconEdit className="size-4" /> <span className="max-sm:sr-only">Edit</span>
          </Link>
          {shareToken && <ShareMenu token={shareToken} />}
        </>
      }
    />
  );
}
