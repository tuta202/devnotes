/**
 * Highlights a reader makes in an article: the stored document and the limits. Finding the words again is in highlight-text.ts.
 * Pure logic only (no DOM, no storage), so it can be tested on its own.
 */
import { anchorAt, newestKept, parseAnchor, sameWords, type Anchor } from "@/lib/highlight-text";

export { cleanNote, countHighlights, findHighlight, joinPieces, removeHighlights, resolveOffset, snapToWords, withNote, MAX_NOTE, type HighlightCounts } from "@/lib/highlight-text";

export type Highlight = Anchor;
export type HighlightDoc = { title: string; items: Highlight[] };

export const HIGHLIGHT_KEY_PREFIX = "devnotes:hl:";
const MAX_QUOTE = 2000;
export const MAX_HIGHLIGHTS = 200;

/** One highlight as received from somewhere that cannot be trusted (a request, the browser's storage); null when it is not a well-formed one. */
export const parseHighlight = (v: unknown): Highlight | null => parseAnchor(v, MAX_QUOTE);

/** The stored value (JSON) as a document; anything unreadable gives an empty one. */
export function parseHighlightDoc(raw: string | null | undefined): HighlightDoc {
  try {
    const o: unknown = raw ? JSON.parse(raw) : null;
    if (!o || typeof o !== "object" || Array.isArray(o)) return { title: "", items: [] };
    const { title, items } = o as { title?: unknown; items?: unknown };
    const seen = new Set<string>();
    const list = (Array.isArray(items) ? items : [])
      .map(parseHighlight)
      .filter((h): h is Highlight => !!h && !seen.has(h.id) && !!seen.add(h.id))
      .slice(0, MAX_HIGHLIGHTS);
    return { title: typeof title === "string" ? title.slice(0, 300) : "", items: list };
  } catch {
    return { title: "", items: [] };
  }
}

/** A highlight for text[start, end); null when nothing is left or it is too long. */
export const makeHighlight = (text: string, start: number, end: number, now?: number): Highlight | null => anchorAt(text, start, end, MAX_QUOTE, now);

/** The id a highlight gets when it is saved again with new words: the same on every device that does it, so they agree on one copy. */
export function nextGeneration(id: string): string | null {
  const m = /^(.*)~(\d{1,3})$/.exec(id);
  const gen = m ? Number(m[2]) + 1 : 1;
  const next = `${m ? m[1] : id}~${gen}`;
  return gen <= 999 && next.length <= 40 ? next : null;
}

/** At most MAX_HIGHLIGHTS, in their order: those with a note stay, and then the newest (the same rule the database follows). */
export const keepMost = (items: Highlight[]): Highlight[] => newestKept(items, MAX_HIGHLIGHTS);

export const sameSpot = sameWords;

/** Adds a highlight unless the same passage is already highlighted; newest last, past the limit the oldest without a note goes. */
export function addHighlight(items: Highlight[], h: Highlight): Highlight[] {
  if (items.some((x) => sameSpot(x, h))) return items;
  return keepMost([...items, h]);
}

const DAY_MS = 86_400_000;
export const LOST_DAYS = 30;

/**
 * Highlights whose passage has been out of the article for LOST_DAYS: nothing paints them and nobody can reach them, yet each keeps one of
 * the 200 places. A highlight with a note is not one of them: it is listed under the article instead, until the reader removes it. `since` is when this browser first saw each one missing (kept between visits); one that is found again starts over.
 */
export function trackLost(since: Record<string, number>, items: Highlight[], visible: ReadonlySet<string>, now: number): { since: Record<string, number>; forget: string[] } {
  const next: Record<string, number> = {};
  const forget: string[] = [];
  for (const h of items) {
    if (visible.has(h.id) || h.note) continue; // one with a note is never let go: the reader wrote it
    const first = Math.min(since[h.id] ?? now, now);
    if (now - first >= LOST_DAYS * DAY_MS) forget.push(h.id);
    else next[h.id] = first;
  }
  return { since: next, forget };
}
