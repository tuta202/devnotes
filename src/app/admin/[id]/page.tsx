import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoteEditor } from "@/components/note-editor";
import { aiAccess } from "@/lib/ai-route";
import { getNoteById, listOwnNoteIndex, listSeriesTitles } from "@/lib/notes";
import { getReview } from "@/lib/reviews";

export const metadata: Metadata = { title: "Edit post" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditNotePage({ params }: PageProps<"/admin/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [note, seriesTitles, noteIndex, review, ai] = await Promise.all([getNoteById(id), listSeriesTitles(), listOwnNoteIndex(), getReview(id), aiAccess()]);
  if (!note) notFound();
  return (
    <NoteEditor
      initial={{
        id: note.id,
        title: note.title,
        slug: note.slug,
        content_md: note.content_md,
        excerpt: note.excerpt,
        share_token: note.share_token,
        tags: note.tags,
        series: note.series_title ?? "",
        series_order: note.series_order,
      }}
      seriesTitles={seriesTitles}
      noteIndex={noteIndex}
      reviewDueOn={review?.due_on ?? null}
      aiEnabled={ai.enabled}
      aiHint={ai.reason ?? undefined}
      aiLeft={ai.left}
    />
  );
}
