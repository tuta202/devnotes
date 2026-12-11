/**
 * Putting the posts of a series in order (admin page /admin/series/[slug]): the pure helpers, shared by the page's editor and the server
 * action. The database applies the same limits (reorder_series in 20261206000100_series_admin.sql).
 */
import type { NoteStatus } from "./note-schema";
import { SLUG_RE, slugify } from "./text";

/** A series cannot have more posts than this (the database refuses more). */
export const MAX_SERIES_POSTS = 500;

export type SeriesPost = {
  id: string;
  slug: string;
  title: string;
  status: NoteStatus;
  updated_at: string;
  /** Whether the person has marked the post as read (only where the posts come from `getAdminSeries`). */
  read?: boolean;
};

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

export function sameOrder(a: readonly { id: string }[], b: readonly { id: string }[]): boolean {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SERIES_ERRORS = {
  invalid: "That order could not be read. Reload the page and try again.",
  changed: "This series changed since you opened the page (a post was added, removed or moved to another series). Reload the page and arrange it again.",
  admin: "Only an administrator can do this.",
  generic: "Could not save the order. Try again later.",
} as const;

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

/** The longest series name (the database refuses more). */
export const MAX_SERIES_NAME = 100;

/** A series name as typed → its title and the slug the series is known by (the same rule the editor uses); null when nothing usable is left. */
export function parseSeriesName(raw: unknown): { title: string; slug: string } | null {
  if (typeof raw !== "string") return null;
  const title = raw.trim().replace(/\s+/g, " ");
  if (title === "" || title.length > MAX_SERIES_NAME) return null;
  const slug = slugify(title, MAX_SERIES_NAME);
  return slug === "" ? null : { title, slug };
}

const LAST_POSITION = 9999;

/** The positions for `count` posts added after position `last` (null/0 = the series has none): last+1, last+2... or null when they would not fit. */
export function appendPositions(last: number | null, count: number): number[] | null {
  const start = (last ?? 0) + 1;
  if (count < 0 || start + count - 1 > LAST_POSITION) return null;
  return Array.from({ length: count }, (_, i) => start + i);
}
