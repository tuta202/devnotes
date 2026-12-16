import { passesReadFilter, type ReadFilter } from "@/lib/read-filter";
import "server-only";
import { cache } from "react";
import { currentUserId } from "@/lib/admin-guard";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { NOTE_STATUSES, type NoteStatus } from "@/lib/note-schema";
import { isShareToken } from "@/lib/share-token";
import { parseHighlightDoc, type Highlight } from "@/lib/highlights";
import { MAX_SERIES_POSTS, type SeriesPost } from "@/lib/series-order";

/**
 * A note shared by link, as the shared page shows it: only what a visitor may know. No id, slug or tags, and of its series only the name
 * and the place in it (never the title or link of another post).
 */
export type SharedNote = {
  title: string;
  excerpt: string;
  content_md: string;
  updated_at: string;
  series_title: string | null;
  series_position: number | null;
  series_count: number | null;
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
  /** When the person bookmarked the post; null = not bookmarked. */
  bookmarked_at: string | null;
  /** Only in search results: the passage of the text that matched (see parseSnippet), null when only the name matched. */
  snippet?: string | null;
};

export type AdminNote = AdminNoteRow & { content_md: string; excerpt: string };

/** A row of the post list: whether the person has marked the post as read comes from its own table. */
export type ListedNote = AdminNoteRow & { read: boolean };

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

/* The signed-in person's own notes: RLS shows nothing else. */

/** The signed-in person's id. Their notes are asked for by owner as well as by RLS: belt and braces, and it keeps every query honest about whose notes it means. */
async function ownerOrFail(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string> {
  const id = await currentUserId(supabase);
  if (!id) fail("Could not load notes", "not signed in");
  return id;
}

export const ADMIN_NOTES_PER_PAGE = 20;

export const MAX_SEARCH_LENGTH = 100;

/** Which of these posts the person has marked as read (RLS shows only their own marks). */
async function readIds(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await supabase.from("note_reads").select("note_id").in("note_id", ids);
  if (error) fail("Could not load the read marks", error.message);
  return new Set((data ?? []).map((r) => r.note_id as string));
}

/** Whether the person has marked this post as read. */
export async function isNoteRead(noteId: string): Promise<boolean> {
  const supabase = await createClient();
  return (await readIds(supabase, [noteId])).has(noteId);
}

/** The page of posts with their read marks. A failure to load the marks does not hide the posts: they show as not read. (A list narrowed to read or unread posts needs the marks, and fails without them.) */
export async function listAllNotes(args: Parameters<typeof findNotes>[0] = {}): Promise<{ rows: ListedNote[]; total: number }> {
  const { rows, total } = await findNotes(args);
  const supabase = await createClient();
  const read = await readIds(supabase, rows.map((r) => r.id)).catch((e) => {
    console.error("listAllNotes: read marks not loaded", e);
    return new Set<string>();
  });
  return { rows: rows.map((r) => ({ ...r, read: read.has(r.id) })), total };
}

/** Without `q`: newest edit first. With `q`: title, slug or text match (accents do not matter), best match first. Bookmarked without a search: most recently bookmarked first. */
async function findNotes({ status, tag, q, bookmarked, read, page = 1, pageSize = ADMIN_NOTES_PER_PAGE }: { status?: NoteStatus; tag?: string; q?: string; bookmarked?: boolean; read?: ReadFilter; page?: number; pageSize?: number } = {}): Promise<{ rows: AdminNoteRow[]; total: number }> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const from = (page - 1) * pageSize;
  const term = q?.trim().slice(0, MAX_SEARCH_LENGTH);
  if (term && read) return searchByRead(supabase, { term, status, tag, bookmarked, read, from, pageSize });
  if (term) {
    const { data, error } = await supabase.rpc("search_my_notes", { p_query: term, p_status: status ?? null, p_tag: tag ?? null, p_limit: pageSize, p_offset: from, p_bookmarked: bookmarked ? true : null });
    if (error) fail("Could not search the notes", error.message);
    const found = (data ?? []) as (AdminNoteRow & { total: number })[];
    // every row also carries the total (the same number): it is read once, from the first
    return { rows: found, total: found[0]?.total ?? 0 };
  }
  // a plain string (not a literal) so the client does not try to type the embed: the rows are cast below
  const columns: string = `id,slug,title,status,share_token,tags,updated_at,series_slug,series_title,series_order,bookmarked_at${read === "read" ? ",note_reads!inner(note_id)" : read === "unread" ? ",note_reads(note_id)" : ""}`;
  let query = supabase
    .from("notes")
    // The read marks are in a table of their own: joined (only the posts that have one) to keep the read posts, left joined and asked
    // for "no mark" to keep the others. The mark itself is not wanted in the rows.
    .select(columns, { count: "exact" })
    .eq("owner_id", owner)
    .range(from, from + pageSize - 1);
  // the same bookmark time can be on many rows (a bulk action), so the edit date and the id keep the order steady from page to page
  query = bookmarked ? query.order("bookmarked_at", { ascending: false }).order("updated_at", { ascending: false }).order("id") : query.order("updated_at", { ascending: false });
  if (status) query = query.eq("status", status);
  if (tag) query = query.contains("tags", [tag]);
  if (bookmarked) query = query.not("bookmarked_at", "is", null);
  if (read === "unread") query = query.is("note_reads", null);
  const { data, error, count } = await query;
  if (pastTheEnd(error)) return { rows: [], total: 0 };
  if (error) fail("Could not load notes", error.message);
  const rows = read ? (data as unknown as (AdminNoteRow & { note_reads?: unknown })[]).map((row) => {
    const { note_reads, ...rest } = row;
    void note_reads;
    return rest as AdminNoteRow;
  }) : (data as unknown as AdminNoteRow[]);
  return { rows, total: count ?? 0 };
}

/** The most matches of a search that are looked through to find the read (or the unread) ones. */
const SEARCH_SCAN_LIMIT = 500;

/**
 * A search narrowed to read or unread posts. The search function in the database does not know about read marks and hands out at most
 * 100 rows a time, so the matches (best first) are read in pages, kept or dropped by their mark here, and the page asked for is cut from
 * what is kept. Beyond SEARCH_SCAN_LIMIT matches the rest are not looked at, which only matters for a search that matches a great many
 * posts; the total is then of the ones looked at.
 */
async function searchByRead(supabase: Awaited<ReturnType<typeof createClient>>, { term, status, tag, bookmarked, read, from, pageSize }: { term: string; status?: NoteStatus; tag?: string; bookmarked?: boolean; read: ReadFilter; from: number; pageSize: number }): Promise<{ rows: AdminNoteRow[]; total: number }> {
  const kept: AdminNoteRow[] = [];
  const PAGE = 100;
  for (let offset = 0; offset < SEARCH_SCAN_LIMIT; offset += PAGE) {
    const { data, error } = await supabase.rpc("search_my_notes", { p_query: term, p_status: status ?? null, p_tag: tag ?? null, p_limit: PAGE, p_offset: offset, p_bookmarked: bookmarked ? true : null });
    if (error) fail("Could not search the notes", error.message);
    const found = (data ?? []) as (AdminNoteRow & { total: number })[];
    const marked = await readIds(supabase, found.map((r) => r.id));
    for (const r of found) if (passesReadFilter(marked.has(r.id), read)) kept.push(r);
    if (found.length < PAGE) break;
  }
  return { rows: kept.slice(from, from + pageSize), total: kept.length };
}

export async function listMatchingNoteIds({ status, tag, q, bookmarked, read }: { status?: NoteStatus; tag?: string; q?: string; bookmarked?: boolean; read?: ReadFilter }, limit: number): Promise<{ ids: string[]; total: number }> {
  // The search function hands out at most 100 rows at a time, so ask for pages of 100.
  const pageSize = 100;
  const ids: string[] = [];
  let total = 0;
  for (let page = 1; ids.length < limit; page++) {
    const got = await findNotes({ status, tag, q, bookmarked, read, page, pageSize });
    if (page === 1) total = got.total;
    ids.push(...got.rows.map((r) => r.id));
    if (got.rows.length < pageSize) break;
  }
  return { ids: ids.slice(0, limit), total };
}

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

export async function countBookmarkedNotes(): Promise<number> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { count, error } = await supabase.from("notes").select("id", { count: "exact", head: true }).eq("owner_id", owner).not("bookmarked_at", "is", null);
  if (error) fail("Could not count bookmarks", error.message);
  return count ?? 0;
}

/** How many of the person's posts they have marked as read. */
export async function countReadNotes(): Promise<number> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { count, error } = await supabase.from("notes").select("id,note_reads!inner(note_id)", { count: "exact", head: true }).eq("owner_id", owner);
  if (error) fail("Could not count the read posts", error.message);
  return count ?? 0;
}

export async function getNoteById(id: string): Promise<AdminNote | null> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase.from("notes").select("id,slug,title,status,share_token,tags,updated_at,content_md,excerpt,series_slug,series_title,series_order,bookmarked_at").eq("owner_id", owner).eq("id", id).maybeSingle();
  if (error) fail("Could not load the note", error.message);
  return data as AdminNote | null;
}

export async function getNoteHighlights(noteId: string): Promise<Highlight[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("note_highlights").select("items").eq("note_id", noteId).maybeSingle();
  if (error) fail("Could not load the highlights", error.message);
  return parseHighlightDoc(JSON.stringify({ items: data?.items ?? [] })).items;
}

export async function listOwnTagCounts(): Promise<{ tag: string; count: number }[]> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase.from("notes").select("tags").eq("owner_id", owner).limit(2000);
  if (error) fail("Could not load tags", error.message);
  const counts = new Map<string, number>();
  for (const row of data as { tags: string[] }[]) for (const t of row.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }));
}

export async function listOwnTags(): Promise<string[]> {
  return (await listOwnTagCounts()).map((t) => t.tag);
}

export async function listOwnNoteIndex(): Promise<{ id: string; slug: string; title: string }[]> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase.from("notes").select("id,slug,title").eq("owner_id", owner).order("updated_at", { ascending: false }).limit(2000);
  if (error) fail("Could not load notes", error.message);
  return data as { id: string; slug: string; title: string }[];
}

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

export async function listSeriesTitles(): Promise<string[]> {
  return (await listAdminSeries()).map((s) => s.series_title).sort((a, b) => a.localeCompare(b, "vi"));
}

/** The order readers get (position, then publication date, then slug, as get_series), but every status and no text. */
export async function getAdminSeries(slug: string): Promise<{ title: string; posts: SeriesPost[] } | null> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const { data, error } = await supabase
    .from("notes")
    .select("id,slug,title,status,updated_at,series_title,note_reads(note_id)")
    .eq("owner_id", owner)
    .eq("series_slug", slug)
    .order("series_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .order("slug", { ascending: true })
    .limit(MAX_SERIES_POSTS);
  if (error) fail("Could not load the series", error.message);
  // `note_reads` is one row at most per post (its key is the post), so it comes back as an object or null; a list is handled as well
  const rows = data as (SeriesPost & { series_title: string; note_reads: unknown })[];
  if (rows.length === 0) return null;
  const marked = (r: unknown) => (Array.isArray(r) ? r.length > 0 : r !== null && r !== undefined);
  return { title: rows[0].series_title, posts: rows.map(({ id, slug, title, status, updated_at, note_reads }) => ({ id, slug, title, status, updated_at, read: marked(note_reads) })) };
}

/** How many posts of each series the person has marked as read, by series slug (a series with none is missing). */
export async function countReadBySeries(): Promise<Record<string, number>> {
  const supabase = await createClient();
  const owner = await ownerOrFail(supabase);
  const counts: Record<string, number> = {};
  const PAGE = 1000; // PostgREST hands out at most this many rows at a time
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("notes")
      .select("id,series_slug,note_reads!inner(note_id)")
      .eq("owner_id", owner)
      .not("series_slug", "is", null)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) fail("Could not count the read posts", error.message);
    for (const r of data as { series_slug: string }[]) counts[r.series_slug] = (counts[r.series_slug] ?? 0) + 1;
    if (data.length < PAGE) break;
  }
  return counts;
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
