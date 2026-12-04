import { slugify } from "@/lib/text";

/**
 * What the Markdown editor does when you type, as plain functions: text and selection in, new text and selection out (or null when the
 * browser's own behaviour should run). The editor applies the result; nothing here touches the DOM, so it is all unit-tested.
 */
export type Edit = { value: string; start: number; end: number };

const lineStart = (v: string, pos: number) => (pos === 0 ? 0 : v.lastIndexOf("\n", pos - 1) + 1);
const lineEnd = (v: string, pos: number) => {
  const i = v.indexOf("\n", pos);
  return i === -1 ? v.length : i;
};

/** Is `pos` inside a fenced code block? (Lists inside code are code, not lists.) */
function inFence(v: string, pos: number): boolean {
  let open = false;
  for (const l of v.slice(0, lineStart(v, pos)).split("\n")) if (/^\s*(```|~~~)/.test(l)) open = !open;
  return open;
}

/* ───────────── lists and quotes: Enter and Tab ───────────── */

const LIST = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(\[[ xX]\]\s+)?/;
const QUOTE = /^\s*(?:>[ \t]?)+/;

/** Enter: continue the list or quote (next bullet, next number, a fresh checkbox); Enter on an empty item ends the list (or steps one level out). */
export function continueList(v: string, start: number, end: number): Edit | null {
  if (start !== end || inFence(v, start)) return null;
  const ls = lineStart(v, start);
  const le = lineEnd(v, start);
  const line = v.slice(ls, le);
  const col = start - ls;

  const m = LIST.exec(line);
  if (m) {
    if (col < m[0].length) return null; // the caret is inside the marker: a plain new line
    const [, indent, marker, gap, box] = m;
    if (line.slice(m[0].length).trim() === "") {
      if (indent.length > 0) {
        const out = indent.slice(Math.min(2, indent.length)) + marker + gap + (box ?? "");
        const value = v.slice(0, ls) + out + v.slice(le);
        return { value, start: ls + out.length, end: ls + out.length };
      }
      return { value: v.slice(0, ls) + v.slice(le), start: ls, end: ls };
    }
    const number = /^(\d+)([.)])$/.exec(marker);
    const next = number ? `${Number(number[1]) + 1}${number[2]}` : marker;
    const insert = `\n${indent}${next}${gap}${box ? "[ ] " : ""}`;
    return { value: v.slice(0, start) + insert + v.slice(end), start: start + insert.length, end: start + insert.length };
  }

  const q = QUOTE.exec(line);
  if (q && col >= q[0].length) {
    if (line.slice(q[0].length).trim() === "") return { value: v.slice(0, ls) + v.slice(le), start: ls, end: ls };
    const insert = `\n${q[0]}`;
    return { value: v.slice(0, start) + insert + v.slice(end), start: start + insert.length, end: start + insert.length };
  }
  return null;
}

/**
 * Tab / Shift+Tab: indent or outdent the selected lines by two spaces. Only inside a list or over several lines: anywhere else
 * Tab keeps moving the keyboard focus (so the editor is never a trap).
 */
export function indentLines(v: string, start: number, end: number, outdent: boolean): Edit | null {
  const multi = v.slice(start, end).includes("\n");
  const ls = lineStart(v, start);
  if (!multi && !LIST.test(v.slice(ls, lineEnd(v, start)))) return null;

  const last = end > start && v[end - 1] === "\n" ? end - 1 : end;
  const le = lineEnd(v, last);
  const lines = v.slice(ls, le).split("\n");
  let firstDelta = 0;
  let total = 0;
  const changed = lines.map((l, i) => {
    let out = l;
    if (!outdent) out = l === "" ? l : `  ${l}`;
    else if (l.startsWith("\t")) out = l.slice(1);
    else out = l.replace(/^ {1,2}/, "");
    const delta = out.length - l.length;
    if (i === 0) firstDelta = delta;
    total += delta;
    return out;
  });
  if (total === 0) return null;
  const value = v.slice(0, ls) + changed.join("\n") + v.slice(le);
  return { value, start: Math.max(ls, start + firstDelta), end: Math.max(ls, end + total) };
}

/* ───────────── typing a bracket, quote or backtick ───────────── */

const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", "`": "`", '"': '"' };
/** What a selection is wrapped in when one of these keys is typed over it. */
const WRAP: Record<string, string> = { ...PAIRS, "*": "*", _: "_", $: "$", "~": "~" };
const WORD = /[\p{L}\p{N}]/u;

/**
 * A key typed in the editor. With text selected, it wraps the selection (`*`, `_`, `$`, `~`, backtick, brackets, quotes). With a bare caret,
 * an opening bracket, backtick or quote also writes its closing one, a closing one already there is stepped over, and nothing is paired
 * in front of a word or after a letter (so apostrophes, "$5" and `**` bullets are left alone).
 */
export function typeChar(v: string, start: number, end: number, key: string): Edit | null {
  if (key.length !== 1) return null;
  if (start !== end) {
    const close = WRAP[key];
    if (close === undefined) return null;
    return { value: v.slice(0, start) + key + v.slice(start, end) + close + v.slice(end), start: start + 1, end: end + 1 };
  }
  const prev = v[start - 1] ?? "";
  const next = v[start] ?? "";
  if (next === key && (key === ")" || key === "]" || key === "}" || key === "`" || key === '"')) return { value: v, start: start + 1, end: start + 1 };
  const close = PAIRS[key];
  if (close === undefined) return null;
  if (key === "`" && prev === "`") return null; // the third backtick of a code fence
  if (key === '"' && WORD.test(prev)) return null; // a closing quote after a word
  if (WORD.test(next)) return null;
  return { value: v.slice(0, start) + key + close + v.slice(start), start: start + 1, end: start + 1 };
}

/** Backspace between an empty pair "(|)" deletes both. */
export function backspacePair(v: string, start: number, end: number): Edit | null {
  if (start !== end || start === 0) return null;
  const open = v[start - 1];
  if (PAIRS[open] === undefined || v[start] !== PAIRS[open]) return null;
  return { value: v.slice(0, start - 1) + v.slice(start + 1), start: start - 1, end: start - 1 };
}

/* ───────────── links ───────────── */

const URL_ONLY = /^https?:\/\/\S+$/;

/** Ctrl+K and the Link button: [selection](url) with "url" selected; if the selection is itself an address, it becomes the target and the text is selected instead. */
export function linkEdit(v: string, start: number, end: number): Edit {
  const sel = v.slice(start, end);
  if (URL_ONLY.test(sel.trim())) {
    const text = "link text";
    return { value: v.slice(0, start) + `[${text}](${sel.trim()})` + v.slice(end), start: start + 1, end: start + 1 + text.length };
  }
  const label = sel || "text";
  const from = start + label.length + 3;
  return { value: v.slice(0, start) + `[${label}](url)` + v.slice(end), start: from, end: from + 3 };
}

/** Pasting an address over selected text makes it a link: the selection stays the text, the pasted address the target. */
export function pasteUrlOverSelection(v: string, start: number, end: number, pasted: string): Edit | null {
  const url = pasted.trim();
  const sel = v.slice(start, end);
  if (start === end || sel.includes("\n") || !URL_ONLY.test(url)) return null;
  const out = `[${sel}](${url})`;
  return { value: v.slice(0, start) + out + v.slice(end), start: start + out.length, end: start + out.length };
}

/* ───────────── [[ links to other notes ]] ───────────── */

export type WikiQuery = { from: number; query: string };

/** If the caret is just after `[[` (and what was typed since is part of a title), where the title starts and what has been typed. */
export function wikiQuery(v: string, caret: number): WikiQuery | null {
  const before = v.slice(lineStart(v, caret), caret);
  const i = before.lastIndexOf("[[");
  if (i === -1) return null;
  const query = before.slice(i + 2);
  if (query.length > 80 || /[[\]|]/.test(query)) return null;
  return { from: caret - query.length, query };
}

export type NoteRef = { slug: string; title: string };

/** The notes whose title (or address) contains what was typed; accents and case do not matter; titles that start with it come first. */
export function filterNotes(index: NoteRef[], query: string, limit = 6): NoteRef[] {
  const k = slugify(query, 100);
  return index
    .map((n) => ({ n, key: slugify(n.title, 100) }))
    .filter((x) => k === "" || x.key.includes(k) || x.n.slug.includes(k))
    .sort((a, b) => Number(b.key.startsWith(k)) - Number(a.key.startsWith(k)) || a.n.title.localeCompare(b.n.title, "vi"))
    .slice(0, limit)
    .map((x) => x.n);
}

/** Replaces what was typed after `[[` with the note's title and closes the link (an existing `]]` is reused). A title that would break the link is written as its address. */
export function acceptWiki(v: string, caret: number, from: number, note: NoteRef): Edit {
  const name = /[[\]|]/.test(note.title) ? note.slug : note.title;
  const skip = v.startsWith("]]", caret) ? 2 : 0;
  const text = `${name}]]`;
  const pos = from + text.length;
  return { value: v.slice(0, from) + text + v.slice(caret + skip), start: pos, end: pos };
}

/* ───────────── toolbar blocks ───────────── */

/** Puts a block on its own lines: a blank-free line break before it unless the caret is at the start of a line. */
const lead = (v: string, pos: number) => (pos === 0 || v[pos - 1] === "\n" ? "" : "\n");

export function tableEdit(v: string, start: number, end: number): Edit {
  const l = lead(v, start);
  const head = "Column 1";
  const text = `${l}| ${head} | Column 2 |\n| --- | --- |\n| Cell | Cell |\n`;
  return { value: v.slice(0, start) + text + v.slice(end), start: start + l.length + 2, end: start + l.length + 2 + head.length };
}

/** "> [!NOTE]" callout around the selection; the kind word is selected so it can be changed at once (NOTE, TIP, IMPORTANT, WARNING, CAUTION). */
export function calloutEdit(v: string, start: number, end: number): Edit {
  const l = lead(v, start);
  const body = (v.slice(start, end) || "Text").split("\n").map((x) => `> ${x}`).join("\n");
  const text = `${l}> [!NOTE]\n${body}\n`;
  return { value: v.slice(0, start) + text + v.slice(end), start: start + l.length + 4, end: start + l.length + 8 };
}

export function diagramEdit(v: string, start: number, end: number): Edit {
  const l = lead(v, start);
  const code = v.slice(start, end) || "graph TD\n  A[Start] --> B[End]";
  const text = `${l}\`\`\`mermaid\n${code}\n\`\`\`\n`;
  const from = start + l.length + 11;
  return { value: v.slice(0, start) + text + v.slice(end), start: from, end: from + code.length };
}

/** Words as the editor's counter shows them: runs of non-space characters. */
export const countWords = (v: string): number => (v.match(/\S+/g) ?? []).length;
