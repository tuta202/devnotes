import type { Metadata } from "next";
import { NoteEditor } from "@/components/note-editor";
import { aiAccess } from "@/lib/ai-route";
import { listOwnNoteIndex, listSeriesTitles } from "@/lib/notes";

export const metadata: Metadata = { title: "New post" };

export default async function NewNotePage() {
  const [seriesTitles, noteIndex] = await Promise.all([listSeriesTitles(), listOwnNoteIndex()]);
  const ai = await aiAccess();
  return <NoteEditor seriesTitles={seriesTitles} noteIndex={noteIndex} aiEnabled={ai.enabled} aiHint={ai.reason ?? undefined} aiLeft={ai.left} aiLimit={ai.limit} />;
}
