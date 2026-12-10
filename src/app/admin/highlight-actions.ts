"use server";

import { requireUser } from "@/lib/admin-guard";
import { MAX_HIGHLIGHTS, cleanNote, parseHighlight, type Highlight } from "@/lib/highlights";

export type HighlightResult = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The database decides whose note it is; only the shape of the highlights is checked here (with the same rules). */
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
    return { ok: false, error: "Could not save the highlight, so it was taken off. Try again." };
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

/** Sets, changes or (with a blank text) removes the note of a highlight that is already saved. */
export async function setHighlightNote(noteId: string, id: string, note: string): Promise<HighlightResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  const text = cleanNote(note);
  if (typeof id !== "string" || id.length === 0 || id.length > 40 || text === null) return { ok: false, error: "That note cannot be saved." };
  const { error } = await guard.supabase.rpc("set_note_highlight_note", { p_note_id: noteId, p_id: id, p_note: text });
  if (error) {
    console.error("setHighlightNote failed", error);
    return { ok: false, error: error.code === "P0002" ? "That highlight is gone, so the note was not saved." : "Could not save the note. Try again." };
  }
  return { ok: true };
}
