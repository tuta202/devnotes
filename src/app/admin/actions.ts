"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/admin-guard";
import { noteInputSchema, type NoteInput } from "@/lib/note-schema";
import { getRevision, listRevisions, type Revision, type RevisionRow } from "@/lib/notes";
import { getReview, nextDueNoteId } from "@/lib/reviews";
import { addDays, isReviewGrade, nextReview, todayLocal, REVIEW_INTERVALS } from "@/lib/review";
import { makeExcerpt, slugify } from "@/lib/text";

export type SaveResult = { ok: true; id: string; slug: string; updated_at: string } | { ok: false; error: string };

/** Saved notes change what the public pages show, so their cached copies are refreshed. */
function refreshPublicPages() {
  revalidatePath("/", "layout");
}

export async function saveNote(input: NoteInput): Promise<SaveResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;

  const parsed = noteInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data." };
  const { id, series, series_order, ...fields } = parsed.data;

  // Series: the slug comes from the name; an existing series keeps its title; no position given = last.
  let seriesCols: { series_title: string | null; series_slug: string | null; series_order: number | null } = { series_title: null, series_slug: null, series_order: null };
  if (series) {
    const seriesSlug = slugify(series, 100);
    if (!seriesSlug) return { ok: false, error: "The series name needs at least one letter or digit." };
    let others = guard.supabase.from("notes").select("series_title,series_order").eq("owner_id", guard.userId).eq("series_slug", seriesSlug);
    if (id) others = others.neq("id", id);
    // Only the last post matters (its title and position): the first row of this order, so one row is enough.
    const { data: peers } = await others.order("series_order", { ascending: false, nullsFirst: false }).limit(1);
    const rows = (peers ?? []) as { series_title: string; series_order: number | null }[];
    seriesCols = {
      series_title: rows[0]?.series_title ?? series,
      series_slug: seriesSlug,
      series_order: series_order ?? Math.min(9999, (rows.find((r) => r.series_order !== null)?.series_order ?? 0) + 1),
    };
  }
  const row = { ...fields, ...seriesCols, excerpt: makeExcerpt(fields.content_md) }; // the summary is always the start of the text: nobody types one any more

  const query = id
    ? guard.supabase.from("notes").update(row).eq("id", id)
    : guard.supabase.from("notes").insert(row);
  const { data, error } = await query.select("id,slug,updated_at").maybeSingle();

  if (error) {
    if (error.code === "23505") return { ok: false, error: "This slug is already used by another post. Please change it." };
    console.error("saveNote failed", error);
    return { ok: false, error: "Could not save the post. Try again later." };
  }
  if (!data) return { ok: false, error: "Post not found, so it could not be updated." };

  refreshPublicPages();
  return { ok: true, id: data.id, slug: data.slug, updated_at: data.updated_at };
}

export async function deleteNote(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Invalid post." };
  const { error } = await guard.supabase.from("notes").delete().eq("id", id);
  if (error) {
    console.error("deleteNote failed", error);
    return { ok: false, error: "Could not delete the post. Try again later." };
  }
  refreshPublicPages();
  return { ok: true };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ───────────── sharing by link ───────────── */

export type ShareResult = { ok: true; token: string | null } | { ok: false; error: string };

/**
 * Makes the post readable by anybody who has its link, and returns the link's secret. The database makes the secret (and keeps it
 * while the post stays shared), so asking again for a post that is already shared returns the same link.
 */
export async function shareNote(noteId: string): Promise<ShareResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  const { data, error } = await guard.supabase.from("notes").update({ status: "unlisted" }).eq("id", noteId).eq("owner_id", guard.userId).select("share_token").maybeSingle();
  if (error) {
    console.error("shareNote failed", error);
    return { ok: false, error: "Could not share the post. Try again later." };
  }
  if (!data?.share_token) return { ok: false, error: "Post not found." };
  refreshPublicPages();
  return { ok: true, token: data.share_token };
}

/** The link stops working at once (the cached copy of the shared page is dropped too). A later share makes a new link. */
export async function stopSharing(noteId: string): Promise<ShareResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  const { data, error } = await guard.supabase.from("notes").update({ status: "private" }).eq("id", noteId).eq("owner_id", guard.userId).select("id").maybeSingle();
  if (error) {
    console.error("stopSharing failed", error);
    return { ok: false, error: "Could not stop sharing. Try again later." };
  }
  if (!data) return { ok: false, error: "Post not found." };
  refreshPublicPages();
  return { ok: true, token: null };
}

/** A new link for a post that is shared: the old link stops working. */
export async function renewShareLink(noteId: string): Promise<ShareResult> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  const { data, error } = await guard.supabase.rpc("renew_share_link", { p_note_id: noteId });
  if (error) {
    console.error("renewShareLink failed", error);
    return { ok: false, error: "Could not make a new link. Try again later." };
  }
  if (typeof data !== "string") return { ok: false, error: "This post is not shared." };
  refreshPublicPages();
  return { ok: true, token: data };
}

/** Earlier versions of a note (the editor's history). */
export async function loadRevisions(noteId: string): Promise<{ ok: true; revisions: RevisionRow[] } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  try {
    return { ok: true, revisions: await listRevisions(noteId) };
  } catch {
    return { ok: false, error: "Could not load the history." };
  }
}

export async function loadRevision(id: string): Promise<{ ok: true; revision: Revision } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(id)) return { ok: false, error: "Invalid version." };
  try {
    const revision = await getRevision(id);
    return revision ? { ok: true, revision } : { ok: false, error: "Version not found." };
  } catch {
    return { ok: false, error: "Could not load the version." };
  }
}

/* ───────────── review reminders ───────────── */

/** Puts a note into the reminder schedule (first reminder tomorrow) or takes it out. */
export async function setReviewEnabled(noteId: string, enabled: boolean): Promise<{ ok: true; dueOn: string | null } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };

  if (!enabled) {
    const { error } = await guard.supabase.from("note_reviews").delete().eq("note_id", noteId);
    if (error) {
      console.error("setReviewEnabled(off) failed", error);
      return { ok: false, error: "Could not turn reminders off. Try again later." };
    }
    revalidatePath("/admin", "layout");
    return { ok: true, dueOn: null };
  }

  const existing = await getReview(noteId);
  if (existing) return { ok: true, dueOn: existing.due_on };
  const dueOn = addDays(todayLocal(), REVIEW_INTERVALS[0]);
  const { error } = await guard.supabase.from("note_reviews").insert({ note_id: noteId, step: 0, due_on: dueOn });
  if (error) {
    console.error("setReviewEnabled(on) failed", error);
    return { ok: false, error: "Could not turn reminders on. Try again later." };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, dueOn };
}

/** Form action behind the three buttons on the review page: records the self-assessment, then moves to the next due note. */
export async function gradeReview(formData: FormData) {
  const guard = await requireUser();
  if (!guard.ok) redirect("/login");
  const noteId = String(formData.get("note_id") ?? "");
  const grade = formData.get("grade");
  if (!UUID.test(noteId) || !isReviewGrade(grade)) redirect("/admin/review");

  const current = await getReview(noteId);
  if (!current) redirect("/admin/review");
  const today = todayLocal();
  const next = nextReview(current.step, grade, today);
  const { error } = await guard.supabase
    .from("note_reviews")
    .update({ step: next.step, due_on: next.dueOn, last_reviewed_on: today, review_count: current.review_count + 1 })
    .eq("note_id", noteId);
  if (error) {
    console.error("gradeReview failed", error);
    redirect(`/admin/review/${noteId}?error=1`);
  }
  revalidatePath("/admin", "layout");
  const nextId = await nextDueNoteId(today, noteId);
  redirect(nextId ? `/admin/review/${nextId}` : "/admin/review?done=1");
}

/**
 * Keeps the note's current saved text in its history before "Restructure with AI" replaces it in the editor, so the text
 * being replaced can always be restored (the history otherwise keeps one version per 5 minutes). Admin only.
 */
export async function snapshotNote(noteId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  const { error } = await guard.supabase.rpc("snapshot_note", { p_note_id: noteId });
  if (error) {
    console.error("snapshotNote failed", error);
    return { ok: false, error: "Could not keep the current version in the history." };
  }
  return { ok: true };
}
