/**
 * The little of Markdown a highlight note understands: `code`, **bold**, *italic*, links, headings, lists and fenced code. No
 * tables, images or HTML: a note is read in a small box beside the text. Everything else stays as typed.
 */
export type Inline =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "strong" | "em"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] };

export type Block = { type: "p"; lines: Inline[][] } | { type: "heading"; text: Inline[] } | { type: "list"; ordered: boolean; start: number; items: Inline[][] } | { type: "code"; text: string };

// An address may hold one level of brackets, as Wikipedia's do.
const URL_PART = String.raw`https?:\/\/(?:[^\s()<>]|\([^\s()<>]*\))+`;
// In order: `code`, [text](address), **bold**, *italic*, _italic_ (not inside a word: snake_case stays), a bare address.
const INLINE = new RegExp(
  [
    "`([^`\\n]+)`",
    String.raw`\[([^\]\n]+)\]\((${URL_PART})\)`,
    String.raw`\*\*(?!\s)([^\n]+?)(?<!\s)\*\*`,
    String.raw`(?<![\w*])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![\w*])`,
    String.raw`(?<!\w)_(?![\s_])([^_\n]+?)(?<![\s_])_(?!\w)`,
    `(${URL_PART})`,
  ].join("|"),
  "g",
);

function parseInline(line: string, links = true): Inline[] {
  const out: Inline[] = [];
  const text = (s: string) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (last?.type === "text") last.text += s;
    else out.push({ type: "text", text: s });
  };
  let at = 0;
  for (const m of line.matchAll(INLINE)) {
    text(line.slice(at, m.index));
    at = m.index + m[0].length;
    const [all, code, label, href, strong, star, under, bare] = m;
    if (code !== undefined) out.push({ type: "code", text: code });
    else if (label !== undefined) {
      if (links) out.push({ type: "link", href, children: parseInline(label, false) });
      else text(all);
    } else if (strong !== undefined) out.push({ type: "strong", children: parseInline(strong, links) });
    else if (star !== undefined || under !== undefined) out.push({ type: "em", children: parseInline(star ?? under, links) });
    else if (links) {
      // The full stop or comma that ends the sentence is not part of the address.
      const url = bare.replace(/[.,;:!?'"]+$/, "");
      out.push({ type: "link", href: url, children: [{ type: "text", text: url }] });
      text(bare.slice(url.length));
    } else text(all);
  }
  text(line.slice(at));
  return out;
}

export function parseNote(note: string): Block[] {
  const lines = note.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  // the paragraph or list that the next line may continue; a blank line ends it
  let open: Block | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```\s*$/.test(lines[i]); i++) code.push(lines[i]);
      blocks.push({ type: "code", text: code.join("\n") });
      open = null;
      continue;
    }
    if (!line.trim()) {
      open = null;
      continue;
    }
    // Every level looks the same: the box is small. `#tag` without a space stays text.
    const heading = /^ {0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
    if (heading?.[1]) {
      blocks.push({ type: "heading", text: parseInline(heading[1]) });
      open = null;
      continue;
    }
    const item = /^\s*(?:[-*]|(\d{1,3})\.)\s+(.*)$/.exec(line);
    if (item) {
      const ordered = item[1] !== undefined;
      if (open?.type !== "list" || open.ordered !== ordered) {
        open = { type: "list", ordered, start: ordered ? Number(item[1]) : 1, items: [] };
        blocks.push(open);
      }
      open.items.push(parseInline(item[2]));
      continue;
    }
    if (open?.type !== "p") {
      open = { type: "p", lines: [] };
      blocks.push(open);
    }
    open.lines.push(parseInline(line));
  }
  return blocks;
}

const inlineText = (parts: Inline[]): string => parts.map((p) => (p.type === "text" || p.type === "code" ? p.text : inlineText(p.children))).join("");

/** The note without its marks, for a preview of a line or two. */
export function noteToPlainText(note: string): string {
  return parseNote(note)
    .map((b) => {
      if (b.type === "code") return b.text;
      if (b.type === "heading") return inlineText(b.text);
      if (b.type === "p") return b.lines.map(inlineText).join("\n");
      return b.items.map((item, i) => `${b.ordered ? `${b.start + i}.` : "•"} ${inlineText(item)}`).join("\n");
    })
    .join("\n");
}
