import "server-only";
import { cache } from "react";
import { currentUserId } from "@/lib/admin-guard";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { NOTE_STATUSES, type NoteStatus } from "@/lib/note-schema";
import { isShareToken } from "@/lib/share-token";
import { MAX_SERIES_POSTS, type SeriesPost } from "@/lib/series-order";

/** A note shared by link, as the shared page shows it: only what a visitor may know (no id, slug, tags or series). */
export type SharedNote = {
  title: string;
  excerpt: string;
  content_md: string;
  updated_at: string;
};

export type RevisionRow = { id: string; created_at: string; title: string; content_length: number };
export type Revision = { id: string; created_at: string; title: string; content_md: string; excerpt: string; tags: string[] };

export type AdminNoteRow = {
  id: string;
  slug: string;
  title: string;
  status: NoteStatus;
  /** The secret of the share link: present exactly while the note is shared. */
  share_token: string | null;
  tags: string[];
  updated_at: string;
  series_slug: string | null;
  series_title: string | null;
  series_order: number | null;
};

export type AdminNote = AdminNoteRow & { content_md: string; excerpt: string };

/** One series of the signed-in person with its size (admin_series_summary). */
export type AdminSeriesSummary = { series_slug: string; series_title: string; note_count: number; last_updated: string };

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

/** PostgREST answers "range not satisfiable" (and no count) when a page starts past the last row: that page is simply empty. */
const pastTheEnd = (error: { code?: string } | null) => error?.code === "PGRST103";

/**
 * The note a share link opens, or null (not a token, no such link, or sharing was stopped). Wrapped in `cache` because the page, its
 * metadata and its preview image ask for the same note while one page is being rendered: the second ask is answered from the first.
 */
export const getSharedNote = cache(async (token: string): Promise<SharedNote | null> => {
  if (!isShareToken(token)) return null;
  const { data, error } = await createPublicClient().rpc("get_shared_note", { p_token: token });
  if (error) fail("Could not load the note", error.message);
  const row = (data as SharedNote[] | null)?.[0];
  return row ?? null;
});

/* ───────────── admin (the signed-in person's own notes: row level security shows nothing else) ───────────── */

/** The signed-in person's id. Their notes are asked for by owner as well as by RLS: belt and braces, and it keeps every query honest about whose notes it means. */
async function ownerOrFail(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string> {
  const id = await currentUserId(supabase);
  if (!id) fail("Could not load notes", "not signed in");
  return id;
}

/** Notes shown on a page of the admin list. */
export const ADMIN_NOTES_PER_PAGE = 25;

/** One page of the admin's note list (any status), newest edit first, with how many match in all. */
export async function listAllNotes({ status, q, page = 1, pageSize = ADMIN_NOTES_PER_PAGE }: { status?: NoteStatus; q?: string; page?: number; pageSize?: number } = {}): Promise<{ rows: AdminNoteRow[]; total: number }> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const from = (page - 1) * pageSize;
  let query = supabase
    .from("notes")
    .select("id,slug,title,status,share_token,tags,updated_at,series_slug,series_title,series_order", { count: "exact" })
    .eq("owner_id", owner)
    .order("updated_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (status) query = query.eq("status", status);
  const term = q?.trim().replace(/[%_,()]/g, " ");
  if (term) query = query.or(`title.ilike.%${term}%,slug.ilike.%${term}%`);
  const { data, error, count } = await query;
  if (pastTheEnd(error)) return { rows: [], total: 0 };
  if (error) fail("Could not load notes", error.message);
  return { rows: data as AdminNoteRow[], total: count ?? 0 };
}

/** How many notes there are in each status (the numbers on the filter chips). Counts only: no rows are read. */
export async function countNotesByStatus(): Promise<Record<NoteStatus | "all", number>> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const head = (status?: NoteStatus) => {
    const q = supabase.from("notes").select("id", { count: "exact", head: true }).eq("owner_id", owner);
    return status ? q.eq("status", status) : q;
  };
  const [all, ...rest] = await Promise.all([head(), ...NOTE_STATUSES.map((s) => head(s))]);
  const failed = [all, ...rest].find((r) => r.error);
  if (failed?.error) fail("Could not count notes", failed.error.message);
  return { all: all.count ?? 0, ...(Object.fromEntries(NOTE_STATUSES.map((s, i) => [s, rest[i].count ?? 0])) as Record<NoteStatus, number>) };
}

export async function getNoteById(id: string): Promise<AdminNote | null> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase.from("notes").select("id,slug,title,status,share_token,tags,updated_at,content_md,excerpt,series_slug,series_title,series_order").eq("owner_id", owner).eq("id", id).maybeSingle();
  if (error) fail("Could not load the note", error.message);
  return data as AdminNote | null;
}

/** The tags the signed-in person already uses, most used first (for the editor's suggestions). Read from their own notes, any status. */
export async function listOwnTags(): Promise<string[]> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase.from("notes").select("tags").eq("owner_id", owner).limit(2000);
  if (error) fail("Could not load tags", error.message);
  const counts = new Map<string, number>();
  for (const row of data as { tags: string[] }[]) for (const t of row.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

/** Slug, title and id of every note of the signed-in person: what [[wiki links]] are matched against. */
export async function listOwnNoteIndex(): Promise<{ id: string; slug: string; title: string }[]> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase.from("notes").select("id,slug,title").eq("owner_id", owner).order("updated_at", { ascending: false }).limit(2000);
  if (error) fail("Could not load notes", error.message);
  return data as { id: string; slug: string; title: string }[];
}

/* ───────────── admin only ───────────── */

/** Every series, whatever the status of its posts, most recently edited first. One row per series: the database does the counting. */
export async function listAdminSeries(): Promise<AdminSeriesSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_series_summary");
  if (error) fail("Could not load series", error.message);
  return (data as (Omit<AdminSeriesSummary, "note_count"> & { note_count: number | string })[]).map((s) => ({
    ...s,
    note_count: Number(s.note_count),
  }));
}

/** Titles of the series that already exist (for the editor's suggestions): one row per series, not one per post. */
export async function listSeriesTitles(): Promise<string[]> {
  return (await listAdminSeries()).map((s) => s.series_title).sort((a, b) => a.localeCompare(b, "vi"));
}

/**
 * The posts of one series in the order readers get them (position, then publication date, then slug: the order of get_series),
 * but with every status, and without their text: only what the ordering page shows. Null when there is no such series.
 */
export async function getAdminSeries(slug: string): Promise<{ title: string; posts: SeriesPost[] } | null> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase
    .from("notes")
    .select("id,slug,title,status,updated_at,series_title")
    .eq("owner_id", owner)
    .eq("series_slug", slug)
    .order("series_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .order("slug", { ascending: true })
    .limit(MAX_SERIES_POSTS);
  if (error) fail("Could not load the series", error.message);
  const rows = data as (SeriesPost & { series_title: string })[];
  if (rows.length === 0) return null;
  return { title: rows[0].series_title, posts: rows.map(({ id, slug, title, status, updated_at }) => ({ id, slug, title, status, updated_at })) };
}

export async function listRevisions(noteId: string): Promise<RevisionRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("note_revisions").select("id,created_at,title,content_length").eq("note_id", noteId).order("created_at", { ascending: false }).limit(50);
  if (error) fail("Could not load the history", error.message);
  return data as RevisionRow[];
}

export async function getRevision(id: string): Promise<Revision | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("note_revisions").select("id,created_at,title,content_md,excerpt,tags").eq("id", id).maybeSingle();
  if (error) fail("Could not load the version", error.message);
  return data as Revision | null;
}
