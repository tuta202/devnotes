import type { Metadata } from "next";
import { NoteEditor } from "@/components/note-editor";
import { listNoteIndex, listSeriesTitles } from "@/lib/notes";

export const metadata: Metadata = { title: "Viết bài mới" };

export default async function NewNotePage() {
  const [seriesTitles, noteIndex] = await Promise.all([listSeriesTitles(), listNoteIndex()]);
  return <NoteEditor seriesTitles={seriesTitles} noteIndex={noteIndex} />;
}
