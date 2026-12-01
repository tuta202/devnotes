import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoteEditor } from "@/components/note-editor";
import { getNoteById, listNoteIndex, listSeriesTitles } from "@/lib/notes";

export const metadata: Metadata = { title: "Edit post" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditNotePage({ params }: PageProps<"/admin/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [note, seriesTitles, noteIndex] = await Promise.all([getNoteById(id), listSeriesTitles(), listNoteIndex()]);
  if (!note) notFound();
  return (
    <NoteEditor
      initial={{
        id: note.id,
        title: note.title,
        slug: note.slug,
        content_md: note.content_md,
        excerpt: note.excerpt,
        status: note.status,
        tags: note.tags,
        series: note.series_title ?? "",
        series_order: note.series_order,
      }}
      seriesTitles={seriesTitles}
      noteIndex={noteIndex}
    />
  );
}
