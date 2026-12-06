/**
 * Highlights a reader makes in an article. Pure logic only (no DOM, no storage), so it can be tested on its own.
 *
 * A highlight is remembered as the quoted text plus a little of the text before and after it. When the page is opened
 * again the quote is looked up in the article's text and the surrounding words pick the right one if the quote occurs
 * more than once. If the author has since rewritten that passage the highlight simply is not shown (it stays in the list).
 */
export type Highlight = { id: string; quote: string; prefix: string; suffix: string; t: number };
export type HighlightDoc = { title: string; items: Highlight[] };

export const HIGHLIGHT_KEY_PREFIX = "devnotes:hl:";
const CONTEXT = 32;
const MAX_QUOTE = 2000;
export const MAX_HIGHLIGHTS = 200;
const MAX_ITEMS = MAX_HIGHLIGHTS;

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
  return { id, quote, prefix, suffix, t: o.t };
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

/** A highlight for text[start, end): whitespace at the edges is dropped; null when nothing is left or it is too long. */
export function makeHighlight(text: string, start: number, end: number, now: number = Date.now()): Highlight | null {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (end <= start || end - start > MAX_QUOTE) return null;
  return {
    id: `${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    quote: text.slice(start, end),
    prefix: text.slice(Math.max(0, start - CONTEXT), start),
    suffix: text.slice(end, end + CONTEXT),
    t: now,
  };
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

/** Where the highlighted quote is in the (current) text, or null when it is not there any more. */
export function locateHighlight(text: string, h: Highlight): { start: number; end: number } | null {
  let best = -1;
  let bestScore = -1;
  for (let i = text.indexOf(h.quote); i !== -1; i = text.indexOf(h.quote, i + 1)) {
    const score = commonSuffix(h.prefix, text.slice(Math.max(0, i - h.prefix.length), i)) + commonPrefix(h.suffix, text.slice(i + h.quote.length, i + h.quote.length + h.suffix.length));
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best < 0 ? null : { start: best, end: best + h.quote.length };
}

/** Adds a highlight unless the same passage is already highlighted; newest last, oldest dropped past the limit. */
export function addHighlight(items: Highlight[], h: Highlight): Highlight[] {
  if (items.some((x) => x.quote === h.quote && x.prefix === h.prefix)) return items;
  return [...items, h].slice(-MAX_ITEMS);
}

export const removeHighlights = (items: Highlight[], ids: string[]): Highlight[] => items.filter((h) => !ids.includes(h.id));

/** The highlights of one article as Markdown quotes, ready to paste into a note. */
export function highlightsToMarkdown(title: string, slug: string, items: Highlight[]): string {
  const quotes = items.map((h) => h.quote.split("\n").map((l) => `> ${l}`).join("\n")).join("\n\n");
  return `## ${title || slug}\n\n${quotes}\n`;
}
