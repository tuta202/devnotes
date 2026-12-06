/**
 * The passage of a note that matched a search, as search_my_notes returns it: the text of the note (Markdown source) with each matching
 * word between two control characters. It is turned into parts to show as plain text, with the matching words as highlights; nothing
 * of it is ever shown as HTML.
 */
export type SnippetPart = { text: string; hit: boolean };

/** Marks around each matching word (the database puts them there: chr(1) before, chr(2) after). */
const START = "\u0001";

/** The parts of a passage, or an empty list when it holds no match (then there is nothing to show). */
export function parseSnippet(raw: string | null | undefined): SnippetPart[] {
  if (!raw || !raw.includes(START)) return [];
  const clean = raw
    .replace(/!?\[([^\]]*)\]\([^)\s]*\)/g, "$1") // [text](address) and ![alt](address) read as their text
    .replace(/[`*#>|]+/g, "") // Markdown marks that mean nothing in a passage
    .replace(/\s+/g, " ")
    .trim();
  const parts: SnippetPart[] = [];
  let hit = false;
  for (const piece of clean.split(/[\u0001\u0002]/)) {
    // The text alternates: outside a match, inside it, outside, ... (a mark is the boundary between two pieces).
    if (piece) parts.push({ text: piece, hit });
    hit = !hit;
  }
  return parts;
}
