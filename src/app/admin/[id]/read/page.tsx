import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoteReader } from "@/components/note-reader";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { IconEdit, IconExternal } from "@/components/ui/icons";
import { getNoteById, getNoteHighlights, listOwnNoteIndex } from "@/lib/notes";
import { resolveWikilinks } from "@/lib/wikilinks";

export const metadata: Metadata = { title: "Read" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Your own note, set up for reading, whatever its status. A private note has no shared page, so this is where it is read with the
 * contents, highlights, focus mode and print that a shared note has. Somebody else's id is "not found", like any other missing note.
 */
export default async function ReadOwnNotePage({ params }: PageProps<"/admin/[id]/read">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [note, index, highlights] = await Promise.all([getNoteById(id), listOwnNoteIndex(), getNoteHighlights(id).catch(() => [])]);
  if (!note) notFound();

  // Your own [[links]] open the other note for reading, the same way.
  const md = resolveWikilinks(note.content_md, index);
  const shareToken = note.share_token;
  const shared = shareToken !== null;

  return (
    <NoteReader
      storageKey={note.slug}
      note={note}
      md={md}
      tags={note.tags}
      tagHref={(t) => `/admin?tag=${encodeURIComponent(t)}`}
      highlights={{ noteId: note.id, initial: highlights }}
      badge={shared ? <Badge tone="warning">Anyone with the link</Badge> : <Badge>Private</Badge>}
      actions={
        <>
          <Link href={`/admin/${note.id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
            <IconEdit className="size-4" /> Edit
          </Link>
          {shared && (
            <Link href={`/p/${shareToken}`} target="_blank" className={buttonClass({ variant: "ghost", size: "sm" })}>
              <IconExternal className="size-4" /> Shared page
            </Link>
          )}
        </>
      }
    />
  );
}
