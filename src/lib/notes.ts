import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import type { NoteStatus } from "@/lib/note-schema";
import { linksTo } from "@/lib/wikilinks";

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
};

export type AdminNote = AdminNoteRow & { content_md: string; excerpt: string; series_title: string | null; series_order: number | null };

export type TagCount = { tag: string; note_count: number };

const SUMMARY = "slug,title,excerpt,tags,published_at";

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

/** Published notes, newest first. */
export async function listPublished({ tag, limit = 30 }: { tag?: string; limit?: number } = {}): Promise<NoteSummary[]> {
  let q = createPublicClient().from("notes").select(SUMMARY).eq("status", "published").order("published_at", { ascending: false }).limit(limit);
  if (tag) q = q.contains("tags", [tag]);
  const { data, error } = await q;
  if (error) fail("Could not load notes", error.message);
  return data as NoteSummary[];
}

/** Every published slug (for generateStaticParams and the sitemap). */
export async function listPublishedSlugs(): Promise<{ slug: string; updated_at: string }[]> {
  const { data, error } = await createPublicClient().from("notes").select("slug,updated_at").eq("status", "published").order("published_at", { ascending: false });
  if (error) fail("Could not load notes", error.message);
  return data as { slug: string; updated_at: string }[];
}

/** One published or unlisted note by slug, or null. */
export async function getPublicNote(slug: string): Promise<PublicNote | null> {
  const { data, error } = await createPublicClient().rpc("get_public_note", { p_slug: slug });
  if (error) fail("Could not load the note", error.message);
  const row = (data as PublicNote[] | null)?.[0];
  return row ?? null;
}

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

export async function listAllNotes({ status, q }: { status?: NoteStatus; q?: string } = {}): Promise<AdminNoteRow[]> {
  const supabase = await createClient();
  let query = supabase.from("notes").select("id,slug,title,status,tags,updated_at,published_at").order("updated_at", { ascending: false }).limit(500);
  if (status) query = query.eq("status", status);
  const term = q?.trim().replace(/[%_,()]/g, " ");
  if (term) query = query.or(`title.ilike.%${term}%,slug.ilike.%${term}%`);
  const { data, error } = await query;
  if (error) fail("Could not load notes", error.message);
  return data as AdminNoteRow[];
}

export async function getNoteById(id: string): Promise<AdminNote | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notes").select("id,slug,title,status,tags,updated_at,published_at,content_md,excerpt,series_title,series_order").eq("id", id).maybeSingle();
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

/** Published notes that contain a [[link]] to this note. */
export async function listBacklinks(note: { slug: string; title: string }): Promise<NoteSummary[]> {
  const { data, error } = await createPublicClient()
    .from("notes")
    .select(`${SUMMARY},content_md`)
    .eq("status", "published")
    .neq("slug", note.slug)
    .like("content_md", "%[[%")
    .limit(200);
  if (error) fail("Could not load links", error.message);
  return (data as (NoteSummary & { content_md: string })[])
    .filter((n) => linksTo(n.content_md, note))
    .map(({ slug, title, excerpt, tags, published_at }) => ({ slug, title, excerpt, tags, published_at }));
}

/* ───────────── admin only ───────────── */

/** Titles of the series that already exist (for the editor's suggestions). */
export async function listSeriesTitles(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notes").select("series_title").not("series_title", "is", null).limit(1000);
  if (error) fail("Could not load series", error.message);
  return [...new Set((data as { series_title: string }[]).map((r) => r.series_title))].sort((a, b) => a.localeCompare(b, "vi"));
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
