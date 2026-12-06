"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/admin-guard";
import { BULK_CHUNK, MAX_BULK, chunk, parseNoteIds } from "@/lib/bulk";
import { NOTE_STATUSES, type NoteStatus } from "@/lib/note-schema";
import { MAX_SEARCH_LENGTH, listMatchingNoteIds } from "@/lib/notes";
import { MAX_TAG_LENGTH } from "@/lib/text";

export type BulkResult = { ok: true; count: number } | { ok: false; error: string };

const refreshPages = () => revalidatePath("/", "layout");

/** The ids of every post the list's current filters match (at most MAX_BULK), for "select all N". */
export async function findMatchingNoteIds(input: { status?: string; tag?: string; q?: string }): Promise<{ ok: true; ids: string[]; total: number } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const status = NOTE_STATUSES.find((s) => s === input.status) as NoteStatus | undefined;
  const tag = typeof input.tag === "string" ? input.tag.trim().slice(0, MAX_TAG_LENGTH) || undefined : undefined;
  const q = typeof input.q === "string" ? input.q.trim().slice(0, MAX_SEARCH_LENGTH) : "";
  try {
    const { ids, total } = await listMatchingNoteIds({ status, tag, q }, MAX_BULK);
    return { ok: true, ids, total };
  } catch {
    return { ok: false, error: "Could not select the posts. Try again later." };
  }
}

/** Deletes the chosen posts (only the caller's own: the owner is checked here and again by the database). */
export async function deleteNotes(rawIds: string[]): Promise<BulkResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const ids = parseNoteIds(rawIds);
  if (!ids) return { ok: false, error: `Choose between 1 and ${MAX_BULK} posts.` };
  let count = 0;
  for (const part of chunk(ids, BULK_CHUNK)) {
    const { data, error } = await guard.supabase.from("notes").delete().eq("owner_id", guard.userId).in("id", part).select("id");
    if (error) {
      console.error("deleteNotes failed", error);
      if (count > 0) refreshPages();
      return { ok: false, error: count > 0 ? `Deleted ${count}, then it stopped. Try again for the rest.` : "Could not delete the posts. Try again later." };
    }
    count += data?.length ?? 0;
  }
  refreshPages();
  return { ok: true, count };
}

/** Stops sharing the chosen posts at once: their links stop working (a later share makes new links). */
export async function makeNotesPrivate(rawIds: string[]): Promise<BulkResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const ids = parseNoteIds(rawIds);
  if (!ids) return { ok: false, error: `Choose between 1 and ${MAX_BULK} posts.` };
  let count = 0;
  for (const part of chunk(ids, BULK_CHUNK)) {
    const { data, error } = await guard.supabase.from("notes").update({ status: "private" }).eq("owner_id", guard.userId).eq("status", "unlisted").in("id", part).select("id");
    if (error) {
      console.error("makeNotesPrivate failed", error);
      if (count > 0) refreshPages();
      return { ok: false, error: count > 0 ? `Stopped sharing ${count}, then it stopped. Try again for the rest.` : "Could not stop sharing. Try again later." };
    }
    count += data?.length ?? 0;
  }
  refreshPages();
  return { ok: true, count };
}
