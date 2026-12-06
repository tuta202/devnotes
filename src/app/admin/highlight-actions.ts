"use server";

import { requireUser } from "@/lib/admin-guard";
import { MAX_HIGHLIGHTS, parseHighlight, type Highlight } from "@/lib/highlights";

export type HighlightResult = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Keeps highlights made on the reading page of one of your own notes, so they are there on every device. The database decides whose note
 * it is and refuses anybody else's; what is checked here is only that the highlights are well formed (the same rules the database applies).
 */
export async function saveHighlights(noteId: string, items: Highlight[]): Promise<HighlightResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_HIGHLIGHTS) return { ok: false, error: "Nothing to save." };
  const clean = items.map(parseHighlight);
  if (clean.some((h) => h === null)) return { ok: false, error: "That highlight cannot be saved." };
  const { error } = await guard.supabase.rpc("add_note_highlights", { p_note_id: noteId, p_items: clean });
  if (error) {
    console.error("saveHighlights failed", error);
    return { ok: false, error: "Could not save the highlight. It stays on this page until you reload." };
  }
  return { ok: true };
}

export async function deleteHighlights(noteId: string, ids: string[]): Promise<HighlightResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_HIGHLIGHTS || ids.some((id) => typeof id !== "string" || id.length > 40)) return { ok: false, error: "Nothing to remove." };
  const { error } = await guard.supabase.rpc("remove_note_highlights", { p_note_id: noteId, p_ids: ids });
  if (error) {
    console.error("deleteHighlights failed", error);
    return { ok: false, error: "Could not remove the highlight. Try again." };
  }
  return { ok: true };
}
