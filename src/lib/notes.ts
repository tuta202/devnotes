import "server-only";
import { cache } from "react";
import { currentUserId } from "@/lib/admin-guard";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { NOTE_STATUSES, type NoteStatus } from "@/lib/note-schema";
import { MAX_SERIES_POSTS, type SeriesPost } from "@/lib/series-order";
import { linksTo, matchesNote } from "@/lib/wikilinks";
import { rankRelated } from "@/lib/related";

export type NoteSummary = {
  slug: string;
  title: string;
  excerpt: string;
  tags: string[];
  published_at: string | null;
};

export type PublicNote = NoteSummary & {
  id: string;
  content_md: string;
  status: NoteStatus;
  updated_at: string;
  series_title: string | null;
  series_slug: string | null;
  series_order: number | null;
};

export type SeriesNote = NoteSummary & { series_title: string; series_order: number | null };
export type SeriesSummary = { series_slug: string; series_title: string; note_count: number; last_published: string | null };
export type RevisionRow = { id: string; created_at: string; title: string; content_length: number };
export type Revision = { id: string; created_at: string; title: string; content_md: string; excerpt: string; tags: string[] };

export type AdminNoteRow = {
  id: string;
  slug: string;
  title: string;
  status: NoteStatus;
  tags: string[];
  updated_at: string;
  published_at: string | null;
  series_slug: string | null;
  series_title: string | null;
  series_order: number | null;
};

export type AdminNote = AdminNoteRow & { content_md: string; excerpt: string };

/** One series with its sizes, any status (admin_series_summary). */
export type AdminSeriesSummary = { series_slug: string; series_title: string; note_count: number; published_count: number; last_updated: string };

export type TagCount = { tag: string; note_count: number };

const SUMMARY = "slug,title,excerpt,tags,published_at";

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

/** PostgREST answers "range not satisfiable" (and no count) when a page starts past the last row: that page is simply empty. */
const pastTheEnd = (error: { code?: string } | null) => error?.code === "PGRST103";

/** Published notes, newest first. */
export async function listPublished({ tag, limit = 30 }: { tag?: string; limit?: number } = {}): Promise<NoteSummary[]> {
  let q = createPublicClient().from("notes").select(SUMMARY).eq("status", "published").order("published_at", { ascending: false }).limit(limit);
  if (tag) q = q.contains("tags", [tag]);
  const { data, error } = await q;
  if (error) fail("Could not load notes", error.message);
  return data as NoteSummary[];
}

/** Notes shown on a public list page (home, a tag). */
export const POSTS_PER_PAGE = 12;

/** One page of published notes, newest first, with how many there are in all (for "Page 2 of 5"). */
export async function listPublishedPage({ tag, page = 1, pageSize = POSTS_PER_PAGE }: { tag?: string; page?: number; pageSize?: number } = {}): Promise<{ items: NoteSummary[]; total: number }> {
  const from = (page - 1) * pageSize;
  let q = createPublicClient()
    .from("notes")
    .select(SUMMARY, { count: "exact" })
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (tag) q = q.contains("tags", [tag]);
  const { data, error, count } = await q;
  if (pastTheEnd(error)) return { items: [], total: 0 };
  if (error) fail("Could not load notes", error.message);
  return { items: data as NoteSummary[], total: count ?? 0 };
}

/** Every published slug (for generateStaticParams and the sitemap). */
export async function listPublishedSlugs(): Promise<{ slug: string; updated_at: string }[]> {
  const { data, error } = await createPublicClient().from("notes").select("slug,updated_at").eq("status", "published").order("published_at", { ascending: false });
  if (error) fail("Could not load notes", error.message);
  return data as { slug: string; updated_at: string }[];
}

/**
 * One published or unlisted note by slug, or null. Wrapped in `cache` because the page and its metadata both ask for the
 * same note while one page is being rendered: the second ask is answered from the first, not the database.
 */
export const getPublicNote = cache(async (slug: string): Promise<PublicNote | null> => {
  const { data, error } = await createPublicClient().rpc("get_public_note", { p_slug: slug });
  if (error) fail("Could not load the note", error.message);
  const row = (data as PublicNote[] | null)?.[0];
  return row ?? null;
});

export async function listTags(): Promise<TagCount[]> {
  const { data, error } = await createPublicClient().rpc("list_tags");
  if (error) fail("Could not load tags", error.message);
  return (data as { tag: string; note_count: number | string }[]).map((t) => ({ tag: t.tag, note_count: Number(t.note_count) }));
}

export async function searchNotes(query: string): Promise<NoteSummary[]> {
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await createPublicClient().rpc("search_notes", { p_query: q, p_limit: 30 });
  if (error) fail("Search failed", error.message);
  return data as NoteSummary[];
}

/* ───────────── admin (uses the signed-in session; row level security lets only an admin through) ───────────── */

/** The signed-in person's id: a person's own notes are asked for by owner (RLS also shows them the published notes of everyone, which are not theirs to manage). */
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
    .select("id,slug,title,status,tags,updated_at,published_at,series_slug,series_title,series_order", { count: "exact" })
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
  const { data, error } = await supabase.from("notes").select("id,slug,title,status,tags,updated_at,published_at,content_md,excerpt,series_slug,series_title,series_order").eq("owner_id", owner).eq("id", id).maybeSingle();
  if (error) fail("Could not load the note", error.message);
  return data as AdminNote | null;
}

/* ───────────── series, links ───────────── */

export async function listSeries(): Promise<SeriesSummary[]> {
  const { data, error } = await createPublicClient().rpc("list_series");
  if (error) fail("Could not load series", error.message);
  return (data as (Omit<SeriesSummary, "note_count"> & { note_count: number | string })[]).map((s) => ({ ...s, note_count: Number(s.note_count) }));
}

/** The published notes of one series in reading order (empty when there is no such series). */
export async function getSeries(slug: string): Promise<SeriesNote[]> {
  const { data, error } = await createPublicClient().rpc("get_series", { p_slug: slug });
  if (error) fail("Could not load the series", error.message);
  return data as SeriesNote[];
}

/** Slug and title of every published note: what [[wiki links]] are matched against. */
export async function listNoteIndex(): Promise<{ slug: string; title: string }[]> {
  const { data, error } = await createPublicClient().from("notes").select("slug,title").eq("status", "published");
  if (error) fail("Could not load notes", error.message);
  return data as { slug: string; title: string }[];
}

/**
 * Published notes that contain a [[link]] to this note.
 * The database only returns each note's link targets (a few bytes), which are matched here; the full text is read just for
 * the notes that match, to ignore links inside code blocks, which the database cannot tell. Most pages read no text at all.
 */
export async function listBacklinks(note: { slug: string; title: string }): Promise<NoteSummary[]> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("list_wikilink_sources");
  if (error) fail("Could not load links", error.message);
  const candidates = (data as (NoteSummary & { links: string[] })[]).filter((n) => n.slug !== note.slug && n.links.some((t) => matchesNote(t, note)));
  if (candidates.length === 0) return [];

  const { data: texts, error: textError } = await db.from("notes").select("slug,content_md").eq("status", "published").in("slug", candidates.map((n) => n.slug));
  if (textError) fail("Could not load links", textError.message);
  const real = new Set((texts as { slug: string; content_md: string }[]).filter((t) => linksTo(t.content_md, note)).map((t) => t.slug));
  return candidates.filter((n) => real.has(n.slug)).map(({ slug, title, excerpt, tags, published_at }) => ({ slug, title, excerpt, tags, published_at }));
}

/**
 * Up to `limit` published notes that share tags with this one, for "Keep reading". One query on the tags column, ranked here;
 * notes in `exclude` (the ones the page already links to, such as the rest of the series) are left out.
 */
export async function listRelatedNotes(note: { slug: string; tags: string[] }, { limit = 3, exclude = [] }: { limit?: number; exclude?: string[] } = {}): Promise<NoteSummary[]> {
  if (note.tags.length === 0) return [];
  try {
    const { data, error } = await createPublicClient().from("notes").select(SUMMARY).eq("status", "published").overlaps("tags", note.tags).order("published_at", { ascending: false }).limit(40);
    if (error) throw new Error(error.message);
    return rankRelated(note, data as NoteSummary[], { limit, exclude });
  } catch (e) {
    // Only an extra at the end of the page: if it cannot be loaded, the post itself must still show.
    console.error("Could not load related notes:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Title, summary and tags of the published notes with these slugs, for the hover preview of links between notes. */
export async function getNotePreviews(slugs: string[]): Promise<Record<string, Pick<NoteSummary, "title" | "excerpt" | "tags">>> {
  if (slugs.length === 0) return {};
  try {
    const { data, error } = await createPublicClient().from("notes").select("slug,title,excerpt,tags").eq("status", "published").in("slug", slugs);
    if (error) throw new Error(error.message);
    return Object.fromEntries((data as Pick<NoteSummary, "slug" | "title" | "excerpt" | "tags">[]).map((n) => [n.slug, { title: n.title, excerpt: n.excerpt, tags: n.tags }]));
  } catch (e) {
    console.error("Could not load previews:", e instanceof Error ? e.message : e);
    return {}; // the links still work, they just show no card on hover
  }
}

/* ───────────── admin only ───────────── */

/** Every series, whatever the status of its posts, most recently edited first. One row per series: the database does the counting. */
export async function listAdminSeries(): Promise<AdminSeriesSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_series_summary");
  if (error) fail("Could not load series", error.message);
  return (data as (Omit<AdminSeriesSummary, "note_count" | "published_count"> & { note_count: number | string; published_count: number | string })[]).map((s) => ({
    ...s,
    note_count: Number(s.note_count),
    published_count: Number(s.published_count),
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
    .order("published_at", { ascending: true, nullsFirst: false })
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
