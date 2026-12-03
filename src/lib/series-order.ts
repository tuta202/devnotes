/**
 * Putting the posts of a series in order (admin page /admin/series/[slug]): the pure helpers, shared by the page's editor and the server
 * action. The database applies the same limits (reorder_series in 20261206000100_series_admin.sql).
 */
import type { NoteStatus } from "./note-schema";
import { SLUG_RE } from "./text";

/** A series cannot have more posts than this (the database refuses more). */
export const MAX_SERIES_POSTS = 500;

export type SeriesPost = { id: string; slug: string; title: string; status: NoteStatus; updated_at: string };

/** A copy of `list` with the item at `from` moved to index `to`. Indexes outside the list are clamped; a move to the same place is a plain copy. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  if (copy.length === 0) return copy;
  const a = Math.min(Math.max(from, 0), copy.length - 1);
  const b = Math.min(Math.max(to, 0), copy.length - 1);
  if (a === b) return copy;
  const [item] = copy.splice(a, 1);
  copy.splice(b, 0, item);
  return copy;
}

/** Whether two lists hold the same ids in the same order. */
export function sameOrder(a: readonly { id: string }[], b: readonly { id: string }[]): boolean {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id);
}

/**
 * The place each post has for a reader: only public posts are listed in the series, so a private or unlisted post has none (null) and
 * the public ones count 1, 2, 3 in order. Returns `{ position, total }` per post.
 */
export function readerPositions(posts: readonly { status: NoteStatus }[]): ({ position: number; total: number } | null)[] {
  const total = posts.filter((p) => p.status === "published").length;
  let seen = 0;
  return posts.map((p) => (p.status === "published" ? { position: ++seen, total } : null));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SERIES_ERRORS = {
  invalid: "That order could not be read. Reload the page and try again.",
  changed: "This series changed since you opened the page (a post was added, removed or moved to another series). Reload the page and arrange it again.",
  admin: "Only an administrator can do this.",
  generic: "Could not save the order. Try again later.",
} as const;

/** Checks what the browser sent before it reaches the database. */
export function parseOrderInput(slug: unknown, ids: unknown): { ok: true; slug: string; ids: string[] } | { ok: false; error: string } {
  if (typeof slug !== "string" || !SLUG_RE.test(slug) || slug.length > 100) return { ok: false, error: SERIES_ERRORS.invalid };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_SERIES_POSTS) return { ok: false, error: SERIES_ERRORS.invalid };
  if (!ids.every((id) => typeof id === "string" && UUID.test(id))) return { ok: false, error: SERIES_ERRORS.invalid };
  const lower = ids.map((id: string) => id.toLowerCase());
  if (new Set(lower).size !== lower.length) return { ok: false, error: SERIES_ERRORS.invalid };
  return { ok: true, slug, ids: lower };
}

/** The sentence for an error message of reorder_series (the raw message is never shown). */
export function seriesErrorMessage(message?: string): string {
  const m = message ?? "";
  if (/the series has changed/i.test(m)) return SERIES_ERRORS.changed;
  if (/admin only/i.test(m)) return SERIES_ERRORS.admin;
  if (/listed twice|invalid series/i.test(m)) return SERIES_ERRORS.invalid;
  return SERIES_ERRORS.generic;
}
