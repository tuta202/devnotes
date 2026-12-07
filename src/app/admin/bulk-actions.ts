"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/admin-guard";
import { bookmarkValue } from "@/lib/bookmarks";
import { BULK_CHUNK, MAX_BULK, chunk, mergeTags, parseNoteIds } from "@/lib/bulk";
import { NOTE_STATUSES, type NoteStatus } from "@/lib/note-schema";
import { MAX_SEARCH_LENGTH, listMatchingNoteIds } from "@/lib/notes";
import { addDays, todayLocal, REVIEW_INTERVALS } from "@/lib/review";
import { MAX_TAG_LENGTH, MAX_TAGS, parseTags } from "@/lib/text";

/** `count`: posts changed. `skipped`: posts left as they were (already as wanted, or the change did not fit). */
export type BulkResult = { ok: true; count: number; skipped: number } | { ok: false; error: string };

const refreshPages = () => revalidatePath("/", "layout");

/** The ids of every post the list's current filters match (at most MAX_BULK), for "select all N". */
export async function findMatchingNoteIds(input: { status?: string; tag?: string; q?: string; bookmarked?: boolean }): Promise<{ ok: true; ids: string[]; total: number } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const status = NOTE_STATUSES.find((s) => s === input.status) as NoteStatus | undefined;
  const tag = typeof input.tag === "string" ? input.tag.trim().slice(0, MAX_TAG_LENGTH) || undefined : undefined;
  const q = typeof input.q === "string" ? input.q.trim().slice(0, MAX_SEARCH_LENGTH) : "";
  try {
    const { ids, total } = await listMatchingNoteIds({ status, tag, q, bookmarked: input.bookmarked === true }, MAX_BULK);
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
  return { ok: true, count, skipped: ids.length - count };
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
  return { ok: true, count, skipped: ids.length - count };
}

/**
 * Bookmarks the chosen posts, or takes their bookmarks off. A post that is already as wanted is left alone (it keeps the time of its
 * first bookmark) and counts as skipped. Like a single bookmark this is not an edit, so no post's "updated" date changes.
 */
export async function bookmarkNotes(rawIds: string[], on: boolean): Promise<BulkResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const ids = parseNoteIds(rawIds);
  if (!ids) return { ok: false, error: `Choose between 1 and ${MAX_BULK} posts.` };
  if (typeof on !== "boolean") return { ok: false, error: "Invalid change." };
  let count = 0;
  for (const part of chunk(ids, BULK_CHUNK)) {
    let query = guard.supabase.from("notes").update({ bookmarked_at: bookmarkValue(on) }).eq("owner_id", guard.userId).in("id", part);
    query = on ? query.is("bookmarked_at", null) : query.not("bookmarked_at", "is", null);
    const { data, error } = await query.select("id");
    if (error) {
      console.error("bookmarkNotes failed", error);
      if (count > 0) revalidatePath("/admin", "layout");
      return { ok: false, error: count > 0 ? `Changed ${count}, then it stopped. Try again for the rest.` : "Could not change the bookmarks. Try again later." };
    }
    count += data?.length ?? 0;
  }
  revalidatePath("/admin", "layout");
  return { ok: true, count, skipped: ids.length - count };
}

/**
 * Puts the chosen posts into the reminder schedule (first reminder tomorrow) or takes them out. A post that already has a schedule keeps
 * it when turning on (so its progress is not reset): it counts as skipped.
 */
export async function setNotesReview(rawIds: string[], enabled: boolean): Promise<BulkResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const ids = parseNoteIds(rawIds);
  if (!ids) return { ok: false, error: `Choose between 1 and ${MAX_BULK} posts.` };
  const dueOn = addDays(todayLocal(), REVIEW_INTERVALS[0]);
  let count = 0;
  for (const part of chunk(ids, BULK_CHUNK)) {
    let changed = 0;
    let error = null;
    if (enabled) {
      // only the caller's own posts; the ones that already have a schedule are left out by "ignore duplicates"
      const owned = await guard.supabase.from("notes").select("id").eq("owner_id", guard.userId).in("id", part);
      if (owned.error) error = owned.error;
      else {
        const rows = (owned.data ?? []).map((n) => ({ note_id: n.id as string, step: 0, due_on: dueOn }));
        const res = rows.length === 0 ? { data: [], error: null } : await guard.supabase.from("note_reviews").upsert(rows, { onConflict: "note_id", ignoreDuplicates: true }).select("note_id");
        error = res.error;
        changed = res.data?.length ?? 0;
      }
    } else {
      const res = await guard.supabase.from("note_reviews").delete().in("note_id", part).select("note_id");
      error = res.error;
      changed = res.data?.length ?? 0;
    }
    if (error) {
      console.error("setNotesReview failed", error);
      if (count > 0) revalidatePath("/admin", "layout");
      return { ok: false, error: count > 0 ? `Changed ${count}, then it stopped. Try again for the rest.` : "Could not change the reminders. Try again later." };
    }
    count += changed;
  }
  revalidatePath("/admin", "layout");
  return { ok: true, count, skipped: ids.length - count };
}

/** Adds some tags to the chosen posts, or removes them. A post that would end with more than MAX_TAGS tags is left as it is. */
export async function changeNoteTags(rawIds: string[], input: string, mode: "add" | "remove"): Promise<BulkResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const ids = parseNoteIds(rawIds);
  if (!ids) return { ok: false, error: `Choose between 1 and ${MAX_BULK} posts.` };
  if (mode !== "add" && mode !== "remove") return { ok: false, error: "Invalid change." };
  const tags = parseTags(typeof input === "string" ? input.slice(0, 500) : "");
  if (tags.length === 0) return { ok: false, error: "Type at least one tag." };

  let count = 0;
  for (const part of chunk(ids, BULK_CHUNK)) {
    const { data, error } = await guard.supabase.from("notes").select("id,tags").eq("owner_id", guard.userId).in("id", part);
    if (error) {
      console.error("changeNoteTags (read) failed", error);
      return { ok: false, error: count > 0 ? `Changed ${count}, then it stopped. Try again for the rest.` : "Could not change the tags. Try again later." };
    }
    // posts that end up with the same tags are changed together, in one request
    const groups = new Map<string, { tags: string[]; ids: string[] }>();
    for (const n of (data ?? []) as { id: string; tags: string[] }[]) {
      const next = mergeTags(n.tags, tags, mode, MAX_TAGS);
      if (!next || (next.length === n.tags.length && next.every((t, i) => t === n.tags[i]))) continue;
      const key = JSON.stringify(next);
      const group = groups.get(key) ?? { tags: next, ids: [] };
      group.ids.push(n.id);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      const res = await guard.supabase.from("notes").update({ tags: group.tags }).eq("owner_id", guard.userId).in("id", group.ids).select("id");
      if (res.error) {
        console.error("changeNoteTags (write) failed", res.error);
        if (count > 0) refreshPages();
        return { ok: false, error: count > 0 ? `Changed ${count}, then it stopped. Try again for the rest.` : "Could not change the tags. Try again later." };
      }
      count += res.data?.length ?? 0;
    }
  }
  refreshPages();
  return { ok: true, count, skipped: ids.length - count };
}
