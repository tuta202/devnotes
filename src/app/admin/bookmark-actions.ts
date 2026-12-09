"use server";

import { revalidatePath } from "next/cache";
import { isUuid, requireUser } from "@/lib/admin-guard";
import { bookmarkValue } from "@/lib/bookmarks";

export type BookmarkResult = { ok: true; bookmarked: boolean } | { ok: false; error: string };

/** Turning it on again keeps the time of the first bookmark, so its place in the list does not jump. The owner is checked here and again by RLS. Shared pages never show the mark, so their cache is left alone. */
export async function setBookmark(noteId: string, on: boolean): Promise<BookmarkResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (typeof noteId !== "string" || !isUuid(noteId) || typeof on !== "boolean") return { ok: false, error: "That post was not found." };

  let query = guard.supabase.from("notes").update({ bookmarked_at: bookmarkValue(on) }).eq("id", noteId).eq("owner_id", guard.userId);
  // only a change is written: no second write for a post that is already as wanted
  query = on ? query.is("bookmarked_at", null) : query.not("bookmarked_at", "is", null);
  const { data, error } = await query.select("id");
  if (error) {
    console.error("setBookmark failed", error);
    return { ok: false, error: on ? "Could not bookmark the post. Try again later." : "Could not remove the bookmark. Try again later." };
  }
  if (!data || data.length === 0) {
    // nothing changed: either it was already as wanted, or the post is not the caller's
    const { data: found } = await guard.supabase.from("notes").select("id").eq("id", noteId).eq("owner_id", guard.userId).maybeSingle();
    if (!found) return { ok: false, error: "That post was not found." };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, bookmarked: on };
}
