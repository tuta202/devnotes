/**
 * The outline of a Markdown note: its headings, of EVERY level, in order. Pure logic (no DOM), so it can be tested on its own.
 *
 * It is not the table of contents of a post (toc.ts keeps only "##" and "###", which is what the reader shows). It exists to compare a raw
 * note with its restructured version: a raw note often has headings at the wrong level, and those are exactly the ones the contents list
 * leaves out or lines up badly, so here every level is listed and the problems are pointed out.
 */
export type OutlineItem = {
  /** 1 to 6: the number of "#". */
  level: number;
  text: string;
  /** The heading is deeper than the one before it by more than one level (a "##" followed by a "####"). */
  skips: boolean;
};

export type OutlineStats = {
  /** How many headings. */
  count: number;
  /** Headings written with a single "#": a post has its own title, so a "#" inside the text is usually a mistake. */
  h1: number;
  /** Headings that skip a level (see OutlineItem.skips). */
  skips: number;
};

const MAX_TEXT = 120;

/** The text of a heading as it reads: links, images and emphasis marks reduced to their words, and cut when very long. */
function plain(raw: string): string {
  const text = raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1).trimEnd()}…` : text;
}

/**
 * Every ATX heading ("# Title" … "###### Title") outside code blocks, in order. A "#" with no space after it ("#hashtag"), seven or more
 * "#", and a line inside a fenced block are not headings. A heading is flagged when it is more than one level deeper than the one before;
 * the first heading is never flagged (a note may start at any level).
 */
export function extractOutline(md: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  let fence: { ch: string; len: number } | null = null;
  let previous = 0;
  for (const line of md.split(/\r?\n/)) {
    const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (f && f[1][0] === fence.ch && f[1].length >= fence.len && f[2].trim() === "") fence = null;
      continue;
    }
    if (f) {
      fence = { ch: f[1][0], len: f[1].length };
      continue;
    }
    const h = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(line);
    if (!h) continue;
    const text = plain(h[2]);
    if (text === "") continue;
    const level = h[1].length;
    items.push({ level, text, skips: previous > 0 && level > previous + 1 });
    previous = level;
  }
  return items;
}

export function outlineStats(items: OutlineItem[]): OutlineStats {
  return { count: items.length, h1: items.filter((i) => i.level === 1).length, skips: items.filter((i) => i.skips).length };
}

/** What is wrong with an outline, in words for the person; an empty list when the levels are in order. */
export function outlineProblems(s: OutlineStats): string[] {
  const out: string[] = [];
  if (s.skips > 0) out.push(`${s.skips} ${s.skips === 1 ? "heading skips" : "headings skip"} a level`);
  if (s.h1 > 0) out.push(`${s.h1} ${s.h1 === 1 ? "heading uses" : "headings use"} a single #`);
  return out;
}
