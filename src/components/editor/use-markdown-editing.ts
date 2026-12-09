"use client";

import { useLayoutEffect, useRef, useState, type Dispatch, type KeyboardEvent, type RefObject, type SetStateAction } from "react";
import { acceptWiki, backspacePair, calloutEdit, continueList, diagramEdit, filterNotes, indentLines, linkEdit, tableEdit, typeChar, wikiQuery, type Edit, type WikiQuery } from "@/lib/editor-keys";

export type ToolId = "wiki" | "h2" | "h3" | "bold" | "italic" | "code" | "block" | "link" | "list" | "task" | "quote" | "callout" | "table" | "diagram";

type NoteRef = { id?: string; slug: string; title: string };

/**
 * Everything the Markdown textarea does besides holding the text: toolbar edits, typing aids (lists, pairs, Tab), and the "[["
 * autocomplete. The text itself stays with the editor (`content` / `setContent`).
 */
export function useMarkdownEditing({
  taRef,
  content,
  setContent,
  showWrite,
  noteIndex,
}: {
  taRef: RefObject<HTMLTextAreaElement | null>;
  content: string;
  setContent: Dispatch<SetStateAction<string>>;
  showWrite: () => void;
  noteIndex: NoteRef[];
}) {
  const pendingSelection = useRef<[number, number] | null>(null);
  // "[[" autocomplete: where the typed title starts and what was typed, the highlighted row, and the position the reader dismissed.
  const [wiki, setWiki] = useState<WikiQuery | null>(null);
  const [wikiRow, setWikiRow] = useState(0);
  const wikiDismissed = useRef<number | null>(null);

  // Put the cursor back after a toolbar button changed the text.
  useLayoutEffect(() => {
    const sel = pendingSelection.current;
    const ta = taRef.current;
    if (sel && ta) {
      ta.focus();
      ta.setSelectionRange(sel[0], sel[1]);
      pendingSelection.current = null;
    }
  }, [content, taRef]);

  /**
   * Puts an edit into the textarea through the browser's own editing command, so Ctrl+Z still undoes it step by step. Only the part that
   * changed is replaced. If the browser refuses (or the textarea is hidden on a phone's Preview tab) the text is set directly instead.
   */
  function applyEdit(ta: HTMLTextAreaElement, r: Edit) {
    const old = ta.value;
    const max = Math.min(old.length, r.value.length);
    let p = 0;
    while (p < max && old[p] === r.value[p]) p++;
    let so = old.length;
    let sn = r.value.length;
    while (so > p && sn > p && old[so - 1] === r.value[sn - 1]) {
      so--;
      sn--;
    }
    // Never cut an emoji in half.
    if (p > 0 && /[\uD800-\uDBFF]/.test(old[p - 1])) p--;
    if (so < old.length && /[\uDC00-\uDFFF]/.test(old[so])) {
      so++;
      sn++;
    }
    let done = false;
    try {
      ta.focus();
      ta.setSelectionRange(p, so);
      const inserted = r.value.slice(p, sn);
      done = inserted ? document.execCommand("insertText", false, inserted) : document.execCommand("delete");
    } catch {
      done = false;
    }
    if (done && ta.value === r.value) {
      ta.setSelectionRange(r.start, r.end);
      return;
    }
    pendingSelection.current = [r.start, r.end];
    setContent(r.value);
  }

  /** Puts `text` where the caret is; functional, so files that finish uploading later never overwrite typing. */
  function insertAtCursor(text: string) {
    const ta = taRef.current;
    const s = ta ? ta.selectionStart : Number.MAX_SAFE_INTEGER;
    const e = ta ? ta.selectionEnd : Number.MAX_SAFE_INTEGER;
    pendingSelection.current = ta ? [s + text.length, s + text.length] : null;
    setContent((prev) => prev.slice(0, s) + text + prev.slice(e));
  }

  function edit(fn: (value: string, start: number, end: number) => Edit) {
    const ta = taRef.current;
    if (!ta) return;
    showWrite();
    applyEdit(ta, fn(ta.value, ta.selectionStart, ta.selectionEnd));
  }
  const wrap = (before: string, after: string, placeholder: string) =>
    edit((v, s, e) => {
      const sel = v.slice(s, e) || placeholder;
      return { value: v.slice(0, s) + before + sel + after + v.slice(e), start: s + before.length, end: s + before.length + sel.length };
    });
  const prefixLines = (prefix: string) =>
    edit((v, s, e) => {
      const lineStart = s === 0 ? 0 : v.lastIndexOf("\n", s - 1) + 1;
      const lines = v.slice(lineStart, e).split("\n");
      return { value: v.slice(0, lineStart) + lines.map((l) => prefix + l).join("\n") + v.slice(e), start: s + prefix.length, end: e + prefix.length * lines.length };
    });
  const codeBlock = () =>
    edit((v, s, e) => {
      const sel = v.slice(s, e) || "code";
      const lead = s === 0 || v[s - 1] === "\n" ? "" : "\n";
      const block = `${lead}\`\`\`\n${sel}\n\`\`\`\n`;
      return { value: v.slice(0, s) + block + v.slice(e), start: s + lead.length + 4, end: s + lead.length + 4 + sel.length };
    });
  const link = () => edit(linkEdit);

  function runTool(id: ToolId) {
    switch (id) {
      case "h2": return prefixLines("## ");
      case "h3": return prefixLines("### ");
      case "bold": return wrap("**", "**", "bold");
      case "italic": return wrap("*", "*", "italic");
      case "code": return wrap("`", "`", "code");
      case "block": return codeBlock();
      case "link": return link();
      case "wiki": return wrap("[[", "]]", "post title");
      case "list": return prefixLines("- ");
      case "task": return prefixLines("- [ ] ");
      case "quote": return prefixLines("> ");
      case "callout": return edit(calloutEdit);
      case "table": return edit(tableEdit);
      case "diagram": return edit(diagramEdit);
    }
  }

  const wikiMatches = wiki ? filterNotes(noteIndex, wiki.query) : [];
  const wikiOpen = wiki !== null && wikiMatches.length > 0;

  function syncWiki(ta: HTMLTextAreaElement) {
    const q = ta.selectionStart === ta.selectionEnd ? wikiQuery(ta.value, ta.selectionStart) : null;
    if (q && wikiDismissed.current === q.from) return setWiki(null);
    if (!q) wikiDismissed.current = null;
    if (wiki?.from === q?.from && wiki?.query === q?.query) return;
    setWikiRow(0);
    setWiki(q);
  }

  function acceptNote(ta: HTMLTextAreaElement, note: { slug: string; title: string }) {
    if (!wiki) return;
    applyEdit(ta, acceptWiki(ta.value, ta.selectionStart, wiki.from, note));
    setWiki(null);
  }

  function onEditorKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    // While an accent or a Vietnamese tone is being composed (Telex, VNI) the keys are not ours.
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    const ta = e.currentTarget;

    if (wikiOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setWikiRow((r) => (r + (e.key === "ArrowDown" ? 1 : wikiMatches.length - 1)) % wikiMatches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        acceptNote(ta, wikiMatches[Math.min(wikiRow, wikiMatches.length - 1)]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        wikiDismissed.current = wiki?.from ?? null;
        setWiki(null);
        return;
      }
    }

    const { value, selectionStart: s, selectionEnd: en } = ta;
    let r: Edit | null = null;
    if (e.key === "Enter" && !e.shiftKey) r = continueList(value, s, en);
    else if (e.key === "Tab") r = indentLines(value, s, en, e.shiftKey);
    else if (e.key === "Backspace") r = backspacePair(value, s, en);
    else r = typeChar(value, s, en, e.key);
    if (r) {
      e.preventDefault();
      applyEdit(ta, r);
    }
  }

  return {
    applyEdit,
    insertAtCursor,
    runTool,
    wrap,
    link,
    onEditorKey,
    syncWiki,
    closeWiki: () => setWiki(null),
    wiki: { open: wikiOpen, matches: wikiMatches, row: wikiRow, accept: acceptNote },
  };
}
