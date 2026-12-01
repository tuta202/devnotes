"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-guard";
import { noteInputSchema, type NoteInput } from "@/lib/note-schema";
import { getRevision, listRevisions, type Revision, type RevisionRow } from "@/lib/notes";
import { makeExcerpt, slugify } from "@/lib/text";

export type SaveResult = { ok: true; id: string; slug: string; updated_at: string } | { ok: false; error: string };

/** Saved notes change what the public pages show, so their cached copies are refreshed. */
function refreshPublicPages() {
  revalidatePath("/", "layout");
}

export async function saveNote(input: NoteInput): Promise<SaveResult> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = noteInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data." };
  const { id, series, series_order, ...fields } = parsed.data;

  // Series: the slug comes from the name; an existing series keeps its title; no position given = last.
  let seriesCols: { series_title: string | null; series_slug: string | null; series_order: number | null } = { series_title: null, series_slug: null, series_order: null };
  if (series) {
    const seriesSlug = slugify(series, 100);
    if (!seriesSlug) return { ok: false, error: "The series name needs at least one letter or digit." };
    let others = guard.supabase.from("notes").select("series_title,series_order").eq("series_slug", seriesSlug);
    if (id) others = others.neq("id", id);
    const { data: peers } = await others.order("series_order", { ascending: false, nullsFirst: false });
    const rows = (peers ?? []) as { series_title: string; series_order: number | null }[];
    seriesCols = {
      series_title: rows[0]?.series_title ?? series,
      series_slug: seriesSlug,
      series_order: series_order ?? Math.min(9999, (rows.find((r) => r.series_order !== null)?.series_order ?? 0) + 1),
    };
  }
  const row = { ...fields, ...seriesCols, excerpt: fields.excerpt || makeExcerpt(fields.content_md) };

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
  const guard = await requireAdmin();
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

/** Earlier versions of a note (the editor's history). */
export async function loadRevisions(noteId: string): Promise<{ ok: true; revisions: RevisionRow[] } | { ok: false; error: string }> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;
  if (!UUID.test(noteId)) return { ok: false, error: "Invalid post." };
  try {
    return { ok: true, revisions: await listRevisions(noteId) };
  } catch {
    return { ok: false, error: "Could not load the history." };
  }
}

export async function loadRevision(id: string): Promise<{ ok: true; revision: Revision } | { ok: false; error: string }> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;
  if (!UUID.test(id)) return { ok: false, error: "Invalid version." };
  try {
    const revision = await getRevision(id);
    return revision ? { ok: true, revision } : { ok: false, error: "Version not found." };
  } catch {
    return { ok: false, error: "Could not load the version." };
  }
}
