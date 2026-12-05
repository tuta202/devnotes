import type { Metadata } from "next";
import { NoteEditor } from "@/components/note-editor";
import { aiConfigured } from "@/lib/ai-route";
import { listNoteIndex, listSeriesTitles } from "@/lib/notes";

export const metadata: Metadata = { title: "New post" };

export default async function NewNotePage() {
  const [seriesTitles, noteIndex] = await Promise.all([listSeriesTitles(), listNoteIndex()]);
  return <NoteEditor seriesTitles={seriesTitles} noteIndex={noteIndex} aiEnabled={aiConfigured()} />;
}
