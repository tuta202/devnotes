"use server";

import { isUuid, requireUser } from "@/lib/admin-guard";

export type ReadResult = { ok: true; read: boolean } | { ok: false; error: string };

/**
 * Marks a post as read or as not read. Marking twice keeps the first mark (a second insert is ignored); unmarking a post that has no mark
 * is not an error. The database decides whose post it is (row level security): a post of somebody else, or one that does not exist,
 * is refused and answered as "not found". Nothing is revalidated: the list is rendered for each request.
 */
export async function setRead(noteId: string, read: boolean): Promise<ReadResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (typeof noteId !== "string" || !isUuid(noteId) || typeof read !== "boolean") return { ok: false, error: "That post was not found." };

  const { error } = read
    ? await guard.supabase.from("note_reads").upsert({ note_id: noteId }, { onConflict: "note_id", ignoreDuplicates: true })
    : await guard.supabase.from("note_reads").delete().eq("note_id", noteId);
  if (error) {
    // 42501: row level security refused (not the caller's post); 23503: the post does not exist
    if (error.code === "42501" || error.code === "23503") return { ok: false, error: "That post was not found." };
    console.error("setRead failed", error);
    return { ok: false, error: read ? "Could not mark the post as read. Try again later." : "Could not mark the post as not read. Try again later." };
  }
  return { ok: true, read };
}
