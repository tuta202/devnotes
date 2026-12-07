/**
 * "Fix heading levels": puts the headings of a Markdown note at consistent levels, by code and without AI.
 *
 * Only the run of "#" at the start of a heading line is rewritten; every other character of the note stays exactly as it was (text,
 * spacing, closing hashes, line endings). The old levels are used only to tell which heading sits inside which, the way a browser builds
 * the outline of a page, and the new levels follow from that nesting:
 *
 *  - a heading deeper than the one before it becomes its child (one level down, however many levels the note skipped);
 *  - a heading as deep as, or shallower than, an earlier one goes back up to the level of the heading it is a sibling of;
 *  - the first level is "##" (a post has its own title, so "#" is not used inside the text) and no level is skipped;
 *  - a single "#" at the very top, with no other "#" in the note, is taken as the note's title: it becomes "##" and the sections under it stay
 *    "##" too, instead of all being pushed one level down under it;
 *  - nothing goes deeper than "######", and headings inside code blocks are never touched.
 *
 * It cannot know what the author meant (a lone "#" in the middle of a note may have been meant as a sibling of the "##" before it): it makes
 * the outline consistent, and the caller shows before and after so that a person decides.
 */
export type HeadingFix = {
  /** The note with its headings at the new levels. The same text as the input when `changed` is 0. */
  text: string;
  /** How many headings changed level. */
  changed: number;
  /** How many headings the note has (outside code blocks). */
  headings: number;
};

/** The level the first (outermost) heading gets. */
export const FIRST_LEVEL = 2;
const DEEPEST = 6;

/** "   ## Title" → indentation, the "#"s, and the rest of the line. A heading needs text after the "#"s: "#hashtag", seven "#" and an empty "##" are not headings. */
const HEADING = /^( {0,3})(#{1,6})([ \t]+\S.*)$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

export function fixHeadingLevels(md: string): HeadingFix {
  const lines = md.split("\n");

  // Pass 1: where the headings are (not inside code), and what level each has now.
  const at: { line: number; level: number }[] = [];
  let fence: { ch: string; len: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, "");
    const f = FENCE.exec(line);
    if (fence) {
      if (f && f[1][0] === fence.ch && f[1].length >= fence.len && f[2].trim() === "") fence = null;
      continue;
    }
    if (f) {
      fence = { ch: f[1][0], len: f[1].length };
      continue;
    }
    const h = HEADING.exec(line);
    if (h) at.push({ line: i, level: h[2].length });
  }
  if (at.length === 0) return { text: md, changed: 0, headings: 0 };

  // A single "#" at the top, with no other "#" in the note, is the note's title.
  const titleFirst = at[0].level === 1 && at.filter((h) => h.level === 1).length === 1;

  // Pass 2: new levels. `stack` holds the old levels of the headings the current one is inside of (strictly increasing).
  const stack: number[] = [];
  const next: number[] = [];
  at.forEach((h, k) => {
    if (k === 0 && titleFirst) {
      next.push(FIRST_LEVEL);
      return;
    }
    while (stack.length > 0 && stack[stack.length - 1] >= h.level) stack.pop();
    stack.push(h.level);
    next.push(Math.min(DEEPEST, FIRST_LEVEL + stack.length - 1));
  });

  // Pass 3: rewrite only the "#"s of the headings that changed.
  let changed = 0;
  at.forEach((h, k) => {
    if (next[k] === h.level) return;
    changed++;
    lines[h.line] = lines[h.line].replace(/^( {0,3})#{1,6}/, (_m, indent: string) => indent + "#".repeat(next[k]));
  });
  return { text: changed === 0 ? md : lines.join("\n"), changed, headings: at.length };
}
