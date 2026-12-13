/**
 * Highlights a reader makes in an article. Pure logic only (no DOM, no storage), so it can be tested on its own.
 *
 * A highlight is remembered as the quoted text plus a little of the text before and after it. When the page is opened
 * again the quote is looked up in the article's text and the surrounding words pick the right one if the quote occurs
 * more than once (`n`, how many copies came before it, tells apart copies that look exactly alike). If the author has since
 * rewritten that passage the highlight simply is not shown (it stays in the list).
 */
export type Highlight = { id: string; quote: string; prefix: string; suffix: string; t: number; n?: number; note?: string };
export type HighlightDoc = { title: string; items: Highlight[] };

export const HIGHLIGHT_KEY_PREFIX = "devnotes:hl:";
const CONTEXT = 32;
const MAX_QUOTE = 2000;
export const MAX_HIGHLIGHTS = 200;
const MAX_ITEMS = MAX_HIGHLIGHTS;
const MAX_N = 9999;
export const MAX_NOTE = 1000; // the database functions hold the same limit

const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);

/** One highlight as received from somewhere that cannot be trusted (a request, the browser's storage); null when it is not a well-formed one. */
export function parseHighlight(v: unknown): Highlight | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id, 40);
  const quote = str(o.quote, MAX_QUOTE);
  const prefix = str(o.prefix, CONTEXT * 2);
  const suffix = str(o.suffix, CONTEXT * 2);
  if (!id || !quote?.trim() || prefix === null || suffix === null || typeof o.t !== "number" || !Number.isFinite(o.t)) return null;
  const n = typeof o.n === "number" && Number.isInteger(o.n) && o.n >= 0 && o.n <= MAX_N ? o.n : undefined;
  const note = o.note === undefined || o.note === null ? undefined : cleanNote(o.note);
  if (note === null) return null;
  return { id, quote, prefix, suffix, t: o.t, ...(n === undefined ? {} : { n }), ...(note ? { note } : {}) };
}

/** A note as the database keeps it: trimmed, and left out when blank. null when it is not text or is too long. */
export function cleanNote(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length <= MAX_NOTE ? t : null;
}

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
      .slice(0, MAX_ITEMS);
    return { title: typeof title === "string" ? title.slice(0, 300) : "", items: list };
  } catch {
    return { title: "", items: [] };
  }
}

/** The pieces of an article's text (one per text node) as one string. Pieces from different blocks (paragraphs, list items…) are separated by a newline. */
export function joinPieces(pieces: { text: string; block: unknown }[]): { text: string; starts: number[] } {
  let text = "";
  const starts: number[] = [];
  pieces.forEach((p, i) => {
    if (i > 0 && p.block !== pieces[i - 1].block) text += "\n";
    starts.push(text.length);
    text += p.text;
  });
  return { text, starts };
}

/** Where a character offset of the joined text falls: which piece and how far into it. `side` decides what a newline between blocks means. */
export function resolveOffset(starts: number[], lengths: number[], offset: number, side: "start" | "end"): { index: number; offset: number } | null {
  if (side === "start") {
    for (let i = 0; i < starts.length; i++) if (offset < starts[i] + lengths[i]) return { index: i, offset: Math.max(0, offset - starts[i]) };
    return null;
  }
  for (let i = starts.length - 1; i >= 0; i--) if (starts[i] < offset) return { index: i, offset: Math.min(lengths[i], offset - starts[i]) };
  return null;
}

const MAX_OCCURRENCES = 500;

/** Every place `quote` stands in `text` (overlaps included), at most MAX_OCCURRENCES. */
function occurrences(text: string, quote: string): number[] {
  const out: number[] = [];
  if (!quote) return out;
  for (let i = text.indexOf(quote); i !== -1 && out.length < MAX_OCCURRENCES; i = text.indexOf(quote, i + 1)) out.push(i);
  return out;
}

const SNAP_WINDOW = 80;
const SNAP_FALLBACK = 30;
const WORD = /[\p{L}\p{N}\p{M}_]/u;
const isWord = (ch: string | undefined) => ch !== undefined && WORD.test(ch);
const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;

/** The word that position `pos` falls inside (not at its edge), or null. Chinese and Japanese have no spaces: the browser's own word rules cut them. */
function wordAround(text: string, pos: number): { from: number; to: number } | null {
  if (!segmenter) {
    let from = pos;
    let to = pos;
    while (from > 0 && isWord(text[from - 1]) && isWord(text[pos]) && pos - from < SNAP_FALLBACK) from--;
    while (to < text.length && isWord(text[to - 1]) && isWord(text[to]) && to - pos < SNAP_FALLBACK) to++;
    const cut = (isWord(text[from - 1]) && isWord(text[from])) || (isWord(text[to - 1]) && isWord(text[to]));
    return from === to || cut ? null : { from, to };
  }
  const from = Math.max(0, pos - SNAP_WINDOW);
  for (const part of segmenter.segment(text.slice(from, pos + SNAP_WINDOW))) {
    const a = from + part.index;
    const b = a + part.segment.length;
    if (a < pos && pos < b) return part.isWordLike ? { from: a, to: b } : null;
    if (a >= pos) break;
  }
  return null;
}

/** Widens text[start, end) so it does not cut a word in two ("each ot|her" becomes "each other"). */
export function snapToWords(text: string, start: number, end: number): { start: number; end: number } {
  return { start: wordAround(text, start)?.from ?? start, end: wordAround(text, end)?.to ?? end };
}

/** A highlight for text[start, end): whitespace at the edges is dropped and a word cut in two is taken whole; null when nothing is left or it is too long. */
export function makeHighlight(text: string, start: number, end: number, now: number = Date.now()): Highlight | null {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (end <= start || end - start > MAX_QUOTE) return null;
  ({ start, end } = snapToWords(text, start, end));
  if (end - start > MAX_QUOTE) return null;
  const quote = text.slice(start, end);
  const n = occurrences(text, quote).indexOf(start);
  return {
    id: `${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    quote,
    prefix: text.slice(Math.max(0, start - CONTEXT), start),
    suffix: text.slice(end, end + CONTEXT),
    t: now,
    ...(n >= 0 && n <= MAX_N ? { n } : {}),
  };
}

/** The id a highlight gets when it is saved again with new words: the same on every device that does it, so they agree on one copy. */
export function nextGeneration(id: string): string | null {
  const m = /^(.*)~(\d{1,3})$/.exec(id);
  const gen = m ? Number(m[2]) + 1 : 1;
  const next = `${m ? m[1] : id}~${gen}`;
  return gen <= 999 && next.length <= 40 ? next : null;
}

const commonSuffix = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
};
const commonPrefix = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
};

/** How many characters around [start, end) are still the ones that stood around the highlight when it was made. */
const contextScore = (text: string, h: Highlight, start: number, end: number) =>
  commonSuffix(h.prefix, text.slice(Math.max(0, start - h.prefix.length), start)) + commonPrefix(h.suffix, text.slice(end, end + h.suffix.length));

const ANCHOR = 12;
const MAX_HITS = 20;
const MIN_FUZZY = 16;
const SIMILAR_ENOUGH = 0.6;
const EDGE = 16;
/** Surroundings that agree this much (of what was saved) say "this is the place". */
const STRONG = 0.6;
const SOME = 0.45;

function hits(text: string, needle: string): number[] {
  const out: number[] = [];
  if (!needle) return out;
  for (let i = text.indexOf(needle); i !== -1 && out.length < MAX_HITS; i = text.indexOf(needle, i + 1)) out.push(i);
  return out;
}

function pairs(s: string): Map<string, number> {
  const m = new Map<string, number>();
  const t = s.toLowerCase().replace(/\s+/g, " ");
  for (let i = 0; i < t.length - 1; i++) {
    const k = t.slice(i, i + 2);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

const sizeOf = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);

function alike(pa: Map<string, number>, sizeA: number, b: string): number {
  const pb = pairs(b);
  const total = sizeA + sizeOf(pb);
  if (total === 0) return 0;
  let shared = 0;
  for (const [k, n] of pa) shared += Math.min(n, pb.get(k) ?? 0);
  return (2 * shared) / total;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const SEPARATORS = /^[\s.,;:!?)\]}"'”’-]+|[\s.,;:!?(\[{"'“‘-]+$/g;

/**
 * True when the passage is the text that stood right before or right after the highlight when it was made: what is left next to a
 * passage that was deleted. Similar-looking neighbours (list items, repeated commands) must not inherit its highlight.
 */
function isNeighbour(passage: string, h: Highlight): boolean {
  const p = squash(passage);
  const n = Math.min(EDGE, p.length);
  const after = squash(h.suffix).replace(SEPARATORS, "");
  const before = squash(h.prefix).replace(SEPARATORS, "");
  return (after.length >= n && after.startsWith(p.slice(0, n))) || (before.length >= n && before.endsWith(p.slice(-n)));
}

type Spot = { start: number; end: number; ctx: number; exact: boolean; nth: number };
const overlap = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;

/** Passages that are mostly the same text as the quote (a few words changed), found between what is left of its first and last words or of the words around it. */
function reworded(text: string, h: Highlight): Spot[] {
  const len = h.quote.length;
  if (len < MIN_FUZZY) return [];
  const k = Math.min(ANCHOR, Math.floor(len / 3));
  const before = h.prefix.slice(-ANCHOR);
  const after = h.suffix.slice(0, ANCHOR);
  const starts = hits(text, h.quote.slice(0, k));
  const ends = hits(text, h.quote.slice(-k)).map((i) => i + k);
  if (before.trim().length >= 6) starts.push(...hits(text, before).map((i) => i + before.length));
  if (after.trim().length >= 6) ends.push(...hits(text, after));
  const min = Math.floor(len * 0.6);
  const max = Math.ceil(len * 1.5) + 8;
  const quotePairs = pairs(h.quote);
  const quoteSize = sizeOf(quotePairs);
  const seen = new Set<string>();
  const found: (Spot & { sim: number })[] = [];
  for (const s0 of starts) {
    for (const e0 of ends) {
      if (e0 - s0 < min || e0 - s0 > max) continue;
      let start = s0;
      let end = e0;
      while (start < end && /\s/.test(text[start])) start++;
      while (end > start && /\s/.test(text[end - 1])) end--;
      const key = `${start}:${end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const passage = text.slice(start, end);
      if (passage === h.quote) continue;
      const sim = alike(quotePairs, quoteSize, passage);
      if (sim >= SIMILAR_ENOUGH && !isNeighbour(passage, h)) found.push({ start, end, sim, ctx: contextScore(text, h, start, end), exact: false, nth: -1 });
    }
  }
  const spots: Spot[] = [];
  for (const f of found.sort((a, b) => b.sim - a.sim)) if (!spots.some((x) => overlap(x, f))) spots.push(f);
  return spots;
}

/** One of several places, or null when none can be told to be the one. Never a guess: a hidden highlight is better than one on the wrong passage. */
function choose(spots: Spot[], h: Highlight): Spot | null {
  if (spots.length <= 1) return spots[0] ?? null;
  const total = h.prefix.length + h.suffix.length;
  const ranked = [...spots].sort((a, b) => b.ctx - a.ctx || a.start - b.start);
  const [best, next] = ranked;
  // The surroundings single one out: what stands around it is what stood around the highlight, and not around the others.
  if (best.ctx >= SOME * total && best.ctx - next.ctx >= Math.max(3, Math.round(total * 0.2))) return best;
  // Several copies with the same surroundings (rows of a table): `n` says which copy it was.
  const tied = ranked.filter((x) => x.ctx === best.ctx);
  if (best.ctx >= STRONG * total && tied.every((x) => x.exact)) return (h.n === undefined ? undefined : tied.find((x) => x.nth === h.n)) ?? tied[0];
  return null;
}

/**
 * Where a highlight is now. The quote itself first; when the author has since changed a few words of it, the passage is looked for
 * between what is left of its own first and last words, or of the words around it, and taken when it is still mostly the same text
 * and is not simply the neighbour of a passage that was deleted. When the same words stand in several places, the one whose
 * surroundings match is taken (`n` breaks a tie between copies that look exactly alike); if the highlighted copy is gone, its highlight
 * is not handed to another copy. Short quotes are only found exactly: too many passages look alike.
 */
export function findHighlight(text: string, h: Highlight): { start: number; end: number; moved: boolean } | null {
  const total = h.prefix.length + h.suffix.length;
  const exact: Spot[] = occurrences(text, h.quote).map((start, nth) => ({ start, end: start + h.quote.length, ctx: contextScore(text, h, start, start + h.quote.length), exact: true, nth }));
  let all = exact;
  // Another passage may be the reworded one while a copy of the quote stands somewhere else: look for it unless a copy sits among its own words.
  if (exact.length === 0 || Math.max(...exact.map((x) => x.ctx)) < STRONG * total) all = [...exact, ...reworded(text, h).filter((f) => !exact.some((x) => overlap(x, f)))];
  const pick = choose(all, h);
  return pick && { start: pick.start, end: pick.end, moved: !pick.exact };
}

/** At most MAX_ITEMS, in their order: those with a note stay, and then the newest (the same rule the database follows). */
export function keepMost(items: Highlight[]): Highlight[] {
  if (items.length <= MAX_ITEMS) return items;
  const keep = new Set(
    items
      .map((h, i) => ({ h, i }))
      .sort((a, b) => Number(!!b.h.note) - Number(!!a.h.note) || b.i - a.i)
      .slice(0, MAX_ITEMS)
      .map((x) => x.i),
  );
  return items.filter((_, i) => keep.has(i));
}

/** The same passage: the same quote and words before it, unless `n` tells copies apart (a highlight made before `n` existed counts as any copy with the same words around it). */
export const sameSpot = (a: Highlight, b: Highlight) => a.quote === b.quote && a.prefix === b.prefix && (a.n === undefined || b.n === undefined || a.n === b.n);

/** Adds a highlight unless the same passage is already highlighted; newest last, past the limit the oldest without a note goes. */
export function addHighlight(items: Highlight[], h: Highlight): Highlight[] {
  if (items.some((x) => sameSpot(x, h))) return items;
  return keepMost([...items, h]);
}

/** The highlight with a new note (none when blank). */
export const withNote = (items: Highlight[], id: string, note: string | null): Highlight[] =>
  items.map((h) => {
    if (h.id !== id) return h;
    const next = { ...h };
    delete next.note;
    return note ? { ...next, note } : next;
  });

export const removeHighlights = (items: Highlight[], ids: string[]): Highlight[] => items.filter((h) => !ids.includes(h.id));

const DAY_MS = 86_400_000;
export const LOST_DAYS = 30;

/** What the reader is told at the top of the article: how many highlights there are, and how many of them carry a note. */
export type HighlightCounts = { total: number; noted: number };

export function countHighlights(items: readonly Highlight[]): HighlightCounts {
  return { total: items.length, noted: items.filter((h) => h.note).length };
}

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
