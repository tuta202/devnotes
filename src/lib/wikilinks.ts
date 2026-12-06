import { outsideCode } from "./markdown-code";
import { slugify } from "./text";

export type NoteRef = { slug: string; title: string; id?: string };

/** [[Note title]], [[note-slug]] or [[note-slug|text to show]] */
const WIKI = /\[\[([^\[\]\n|]+?)(?:\|([^\[\]\n]+?))?\]\]/g;

/** Every [[…]] link outside code: what it points at and the text it shows. */
export function extractWikilinks(md: string): { target: string; label: string }[] {
  const found: { target: string; label: string }[] = [];
  outsideCode(md, (text) => {
    for (const m of text.matchAll(WIKI)) {
      const target = m[1].trim();
      found.push({ target, label: (m[2] ?? m[1]).trim() });
    }
    return text;
  });
  return found;
}

/** A target matches a note by its slug or by its title (accents, case and spacing do not matter). */
export function matchesNote(target: string, note: NoteRef): boolean {
  const key = slugify(target, 100);
  return key !== "" && (note.slug === key || slugify(note.title, 100) === key);
}

export function findNote(target: string, index: NoteRef[]): NoteRef | undefined {
  return index.find((n) => n.slug === slugify(target, 100)) ?? index.find((n) => matchesNote(target, n));
}

/**
 * Turns [[…]] into Markdown links to the notes in `index` (by default to the reading page of your own note, which needs its `id`). A link that matches no note becomes plain text
 * (readers never see brackets), or stays as typed with `keepUnresolved` (the editor preview shows what still needs fixing).
 */
export function resolveWikilinks(md: string, index: NoteRef[], { keepUnresolved = false, href = (n) => (n.id ? `/admin/${n.id}/read` : "") }: { keepUnresolved?: boolean; href?: (note: NoteRef) => string } = {}): string {
  return outsideCode(md, (text) =>
    text.replace(WIKI, (whole, rawTarget: string, rawLabel?: string) => {
      const target = rawTarget.trim();
      const label = (rawLabel ?? rawTarget).trim();
      const note = findNote(target, index);
      const to = note ? href(note) : "";
      if (note && to) return `[${label}](${to})`; // a note without an address (nobody to open it for) reads as plain text
      return keepUnresolved ? whole : label;
    }),
  );
}

/** Does this Markdown contain a [[…]] link that points at `note`? */
export function linksTo(md: string, note: NoteRef): boolean {
  return extractWikilinks(md).some((l) => matchesNote(l.target, note));
}
