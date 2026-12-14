"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { deleteHighlights, saveHighlights, setHighlightNote } from "@/app/admin/highlight-actions";
import { announceRows, registerActions, type SummaryRow } from "@/components/highlight-count";
import { NoteText } from "@/components/note-text";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { loadHighlightDoc, loadLostSince, storeHighlightDoc, storeLostSince } from "@/lib/highlight-storage";
import { MAX_HIGHLIGHTS, MAX_NOTE, addHighlight, cleanNote, findHighlight, joinPieces, makeHighlight, nextGeneration, removeHighlights, resolveOffset, sameSpot, trackLost, withNote, type Highlight } from "@/lib/highlights";
import { keepOnScreen } from "@/lib/keep-on-screen";

const NAME = "note-highlight";
/** A highlight that carries a note is painted a little stronger, so the reader can tell which ones to click. */
const NOTED = "note-highlight-noted";
/** Shown for a moment on the highlight the reader picked from the list, so the eye finds it after the page has scrolled. */
const FLASH = "note-highlight-flash";
/** Text inside these is not part of the article's own words (formulas are drawn twice, diagrams are drawn by script, buttons are controls). */
const SKIP = ".katex, [data-mermaid], [data-hl-skip], script, style, button, svg";
const BLOCK = "p, li, h1, h2, h3, h4, h5, h6, pre, td, th, blockquote, figcaption, figure, div";
const BLOCK_TAGS = new Set(BLOCK.split(", ").map((t) => t.toUpperCase()).concat(["UL", "OL", "TABLE", "THEAD", "TBODY", "TR", "SECTION", "ARTICLE", "HR"]));

/** Spaces the HTML source has between block elements ("</ul>\n<p>") are not text the reader sees: only a space between two inline things counts. */
function isLayoutWhitespace(node: Text): boolean {
  if (node.data.trim()) return false;
  if (node.parentElement?.closest("pre")) return false;
  const inline = (s: Node | null) => !!s && (s.nodeType === Node.TEXT_NODE || !BLOCK_TAGS.has((s as Element).tagName));
  return !(inline(node.previousSibling) && inline(node.nextSibling));
}

type Piece = { node: Text; text: string; block: Element | null };
type Painted = { id: string; range: Range };
type Row = { id: string; quote: string; note: string };
type Floating =
  | { kind: "add"; top: number; left: number; start: number; end: number; under: number }
  // A click on highlighted text: what is there, with its notes.
  | { kind: "open"; top: number; left: number; rows: Row[] }
  // Writing a note: for a highlight that exists (`id`) or for one that is only made when the note is saved (`draft`).
  | { kind: "edit"; top: number; left: number; quote: string; text: string; id?: string; draft?: Highlight };

const POPUP_WIDTH = 392; // the box of a note (w-96) and a margin
/** The left edge that keeps the box on the screen; on a phone, where it is narrower than this, the margin. */
const popupLeft = (x: number) => Math.max(8, Math.min(window.innerWidth - POPUP_WIDTH, x));
const EDITOR_HEIGHT = 200;
/** Where the note editor goes for a selection: under it, or above it when there is no room below (so it never covers the words it is about). */
const editorTop = (rect: { top: number; bottom: number }) => (rect.bottom + 8 + EDITOR_HEIGHT <= window.innerHeight ? rect.bottom + 8 : Math.max(8, rect.top - EDITOR_HEIGHT - 8));
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

function collectPieces(root: Element): Piece[] {
  const out: Piece[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const node = n as Text;
    const parent = node.parentElement;
    if (!parent || !node.data || parent.closest(SKIP) || isLayoutWhitespace(node)) continue;
    out.push({ node, text: node.data, block: parent.closest(BLOCK) });
  }
  return out;
}

function coveredPart(range: Range, node: Text): [number, number] | null {
  const len = node.length;
  const a = range.comparePoint(node, 0); // -1: this node starts before the range does
  const b = range.comparePoint(node, len); // 1: it ends after the range does
  if (b === -1 || a === 1) return null;
  const from = a === -1 ? range.startOffset : 0;
  const to = b === 1 ? range.endOffset : len;
  return to > from ? [from, to] : null;
}

const supported = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

const coarsePointer = () => window.matchMedia("(pointer: coarse)").matches;

/** Painted with the CSS Custom Highlight API, so the article's HTML is not touched. Without `sync` (shared page) highlights live in this browser; with it they are kept in the database and saved in the background (a failed save removes the mark and says so). */
export function HighlightTools({ slug, title, articleId, sync }: { slug: string; title: string; articleId: string; sync?: { noteId: string; initial: Highlight[] } }) {
  const { toast } = useToast();
  const noteId = sync?.noteId;
  const initial = sync?.initial;
  const [float, setFloat] = useState<Floating | null>(null);
  // Highlights with a note whose passage is no longer in the article: listed under it instead of being let go.
  const [lost, setLost] = useState<Highlight[]>([]);
  const noteBox = useRef<HTMLTextAreaElement>(null);
  // The last save of the highlights, so a note on a highlight that was only just made waits until the database has it.
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  // The list of highlights while they are synced (the database's copy as the page was loaded, plus what was changed here since).
  const items = useRef<Highlight[]>([]);
  const itemsFor = useRef<string | null>(null);
  const painted = useRef<Painted[]>([]);
  const settled = useRef<string | null>(null);
  // The effect owns the document listeners; the popup's buttons call its latest add/remove through these.
  const addRef = useRef<(start: number, end: number) => void>(() => {});
  const removeRef = useRef<(ids: string[]) => void>(() => {});
  const startNoteRef = useRef<(start: number, end: number, at: { top: number; left: number }) => void>(() => {});
  const editNoteRef = useRef<(id: string, at: { top: number; left: number }) => void>(() => {});
  const saveNoteRef = useRef<(f: Extract<Floating, { kind: "edit" }>) => void>(() => {});

  useEffect(() => {
    const article = document.getElementById(articleId);
    const root = article?.querySelector(".prose") ?? null;
    if (!root || !supported()) return;
    if (noteId !== undefined && itemsFor.current !== noteId) {
      items.current = initial ?? [];
      itemsFor.current = noteId;
    }
    const current = (): Highlight[] => (noteId !== undefined ? items.current : loadHighlightDoc(slug).items);

    // Finding an edited passage costs far more than finding an unchanged one, so each answer is kept while the article's text stays the same.
    let memoText = "";
    const memo = new Map<string, ReturnType<typeof findHighlight>>();
    function locate(text: string, h: Highlight) {
      if (text !== memoText) {
        memoText = text;
        memo.clear();
      }
      if (!memo.has(h.id)) memo.set(h.id, findHighlight(text, h));
      return memo.get(h.id) ?? null;
    }

    function paint() {
      if (!root) return;
      const pieces = collectPieces(root);
      const { text, starts } = joinPieces(pieces);
      const lens = pieces.map((p) => p.text.length);
      const next: Painted[] = [];
      const plain: Range[] = [];
      const noted: Range[] = [];
      const missing: Highlight[] = [];
      const found: { start: number; row: SummaryRow }[] = [];
      for (const h of current()) {
        const at = locate(text, h);
        const s = at && resolveOffset(starts, lens, at.start, "start");
        const e = at && resolveOffset(starts, lens, at.end, "end");
        if (!s || !e) {
          if (h.note) missing.push(h);
          continue;
        }
        const range = document.createRange();
        range.setStart(pieces[s.index].node, s.offset);
        range.setEnd(pieces[e.index].node, e.offset);
        next.push({ id: h.id, range });
        found.push({ start: at.start, row: { id: h.id, quote: h.quote, note: h.note, found: true } });
        (h.note ? noted : plain).push(range);
      }
      painted.current = next;
      for (const [name, ranges] of [[NAME, plain], [NOTED, noted]] as const) {
        if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
        else CSS.highlights.delete(name);
      }
      // What is painted in reading order, then the notes whose passage is gone (they are still listed under the article); a plain highlight that cannot be found is not counted.
      announceRows([...found.sort((a, b) => a.start - b.start).map((x) => x.row), ...missing.map((h) => ({ id: h.id, quote: h.quote, note: h.note, found: false }))]);
      setLost((prev) => (prev.length === missing.length && prev.every((h, i) => h.id === missing[i].id && h.note === missing[i].note) ? prev : missing));
    }

    // A passage the author has since reworded is saved again with its new words, so the next edit starts from the text as it is now. The new copy is saved before the old one is removed: a failure leaves both, never neither. Its id comes from the old one (nextGeneration), so two devices that do this at the same moment make the same copy and the database keeps one.
    function heal() {
      if (!root) return;
      const { text } = joinPieces(collectPieces(root));
      const swaps: { old: Highlight; fresh: Highlight }[] = [];
      for (const h of current()) {
        const at = locate(text, h);
        const made = at?.moved ? makeHighlight(text, at.start, at.end, h.t) : null;
        const id = nextGeneration(h.id);
        if (made && id) swaps.push({ old: h, fresh: { ...made, id, ...(h.note ? { note: h.note } : {}) } });
      }
      // Near the limit the database would drop the oldest highlight to make room for the new copy: then the passage is only painted.
      if (swaps.length === 0 || current().length + swaps.length > MAX_HIGHLIGHTS) return;
      const swap = (list: Highlight[]) => list.map((h) => swaps.find((x) => x.old.id === h.id)?.fresh ?? h);
      if (noteId === undefined) {
        const doc = loadHighlightDoc(slug);
        storeHighlightDoc(slug, { title: doc.title || title, items: swap(doc.items) });
        return;
      }
      void saveHighlights(noteId, swaps.map((x) => x.fresh)).then((res) => {
        if (!res.ok) return;
        items.current = swap(items.current);
        void deleteHighlights(noteId, swaps.map((x) => x.old.id));
        paint();
      });
    }

    // A highlight whose passage has been gone for 30 days (seen missing on every visit since) is let go, so it stops taking one of the 200 places.
    function tidy() {
      const list = current();
      if (list.length === 0) return;
      const key = noteId ?? slug;
      const { since, forget } = trackLost(loadLostSince(key), list, new Set(painted.current.map((p) => p.id)), Date.now());
      storeLostSince(key, since);
      if (forget.length === 0) return;
      if (noteId === undefined) {
        const doc = loadHighlightDoc(slug);
        storeHighlightDoc(slug, { title: doc.title || title, items: removeHighlights(doc.items, forget) });
        return;
      }
      void deleteHighlights(noteId, forget).then((res) => {
        if (res.ok) items.current = removeHighlights(items.current, forget);
      });
    }

    function selectionOffsets(): { start: number; end: number; rect: DOMRect } | null {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !root) return null;
      const range = sel.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return null;
      const pieces = collectPieces(root);
      const { text, starts } = joinPieces(pieces);
      let first = -1;
      let from = 0;
      let to = 0;
      pieces.forEach((p, i) => {
        const part = coveredPart(range, p.node);
        if (!part) return;
        if (first < 0) {
          first = i;
          from = starts[i] + part[0];
        }
        to = starts[i] + part[1];
      });
      if (first < 0 || !text.slice(from, to).trim()) return null;
      return { start: from, end: to, rect: range.getBoundingClientRect() };
    }

    function place(rect: { top: number; bottom: number; left: number; width: number }): { top: number; left: number } {
      const below = coarsePointer() || rect.top < 56;
      const top = below ? rect.bottom + 10 : rect.top - 46;
      const left = Math.min(window.innerWidth - 150, Math.max(8, rect.left + rect.width / 2 - 60));
      return { top, left };
    }

    let frame = 0;
    function onSelection() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const sel = selectionOffsets();
        if (sel) setFloat({ kind: "add", ...place(sel.rect), start: sel.start, end: sel.end, under: editorTop(sel.rect) });
        else setFloat((f) => (f?.kind === "add" ? null : f));
      });
    }

    function onClick(e: MouseEvent) {
      if (!window.getSelection()?.isCollapsed || (e.target as Element).closest("a, button")) return;
      const ids = painted.current
        .filter(({ range }) => Array.from(range.getClientRects()).some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom))
        .map((p) => p.id);
      const rows = current()
        .filter((h) => ids.includes(h.id))
        .map((h) => ({ id: h.id, quote: h.quote, note: h.note ?? "" }));
      const next: Floating | null = rows.length ? { kind: "open", top: e.clientY + 14, left: popupLeft(e.clientX - 60), rows } : null;
      // A note being written is not thrown away by a click somewhere else in the article.
      setFloat((f) => (f?.kind === "edit" ? f : next));
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFloat(null);
      else if ((e.key === "h" || e.key === "H") && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as Element).closest("input, textarea, select, [contenteditable]")) {
        const sel = selectionOffsets();
        if (sel) {
          e.preventDefault();
          add(sel.start, sel.end);
        }
      }
    }

    function commit(h: Highlight) {
      const before = current();
      const after = addHighlight(before, h);
      if (noteId !== undefined) {
        if (after !== before) {
          items.current = after;
          pending.current = saveHighlights(noteId, [h]).then((res) => {
            if (res.ok) return;
            items.current = removeHighlights(items.current, [h.id]);
            paint();
            toast(res.error, "danger");
          });
        }
      } else if (!storeHighlightDoc(slug, { title, items: after })) {
        toast("This browser would not keep the highlight (private browsing, or its storage is full), so it was not added.", "danger");
        return;
      }
      window.getSelection()?.removeAllRanges();
      setFloat(null);
      paint();
    }

    function add(start: number, end: number) {
      if (!root) return;
      const { text } = joinPieces(collectPieces(root));
      const h = makeHighlight(text, start, end);
      if (h) commit(h);
    }

    // The note of a highlight that is already saved. It is shown at once; a failed save puts the old note back and says so.
    function setNoteOf(id: string, note: string) {
      const prev = current().find((h) => h.id === id)?.note ?? "";
      if (prev === note) {
        setFloat(null);
        return;
      }
      if (noteId !== undefined) {
        items.current = withNote(items.current, id, note || null);
        pending.current = pending.current
          .catch(() => undefined)
          .then(() => setHighlightNote(noteId, id, note))
          .then((res) => {
            if (res.ok) return;
            items.current = withNote(items.current, id, prev || null);
            paint();
            toast(res.error, "danger");
          });
      } else {
        const doc = loadHighlightDoc(slug);
        if (!storeHighlightDoc(slug, { title: doc.title || title, items: withNote(doc.items, id, note || null) })) {
          toast("This browser would not save the note, so it was not changed. Try again.", "danger");
          return;
        }
      }
      setFloat(null);
      paint();
    }

    // From the list in the header: take the reader to a highlight and mark it for a moment.
    let flashTimer = 0;
    function jump(id: string) {
      const target = painted.current.find((p) => p.id === id);
      if (!target) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.range.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      const flash = new Highlight(target.range);
      flash.priority = 1;
      CSS.highlights.set(FLASH, flash);
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => CSS.highlights.delete(FLASH), 1800);
    }
    registerActions({ jump, remove: (id) => removeRef.current([id]) });

    addRef.current = add;
    startNoteRef.current = (start, end, at) => {
      if (!root) return;
      const { text } = joinPieces(collectPieces(root));
      const h = makeHighlight(text, start, end);
      if (!h) return;
      // The passage is already highlighted: write on that highlight instead of making a second one.
      const same = current().find((x) => sameSpot(x, h));
      window.getSelection()?.removeAllRanges();
      setFloat({ kind: "edit", ...at, quote: (same ?? h).quote, text: same?.note ?? "", ...(same ? { id: same.id } : { draft: h }) });
    };
    editNoteRef.current = (id, at) => {
      const h = current().find((x) => x.id === id);
      if (h) setFloat({ kind: "edit", ...at, quote: h.quote, text: h.note ?? "", id });
    };
    saveNoteRef.current = (f) => {
      const note = cleanNote(f.text);
      if (note === null) return;
      if (f.draft) commit(note ? { ...f.draft, note } : f.draft);
      else if (f.id) setNoteOf(f.id, note);
    };
    removeRef.current = (ids) => {
      if (noteId !== undefined) {
        const gone = items.current.filter((h) => ids.includes(h.id));
        items.current = removeHighlights(items.current, ids);
        void deleteHighlights(noteId, ids).then((res) => {
          if (res.ok) return;
          items.current = [...items.current, ...gone].sort((a, b) => a.t - b.t);
          paint();
          toast(res.error, "danger");
        });
      } else {
        const doc = loadHighlightDoc(slug);
        if (!storeHighlightDoc(slug, { title: doc.title || title, items: removeHighlights(doc.items, ids) })) {
          toast("This browser would not save the change, so the highlight is still there. Try again.", "danger");
          setFloat(null);
          return;
        }
      }
      setFloat(null);
      paint();
    };

    // Highlights made in this browser before they were kept in the database: send what the database does not have yet, then forget the
    // local copy. If sending fails the local copy stays for the next time.
    if (noteId !== undefined) {
      const local = loadHighlightDoc(slug).items;
      const fresh = local.filter((l) => !items.current.some((k) => k.id === l.id || (k.quote === l.quote && k.prefix === l.prefix)));
      if (local.length > 0 && fresh.length === 0) storeHighlightDoc(slug, { title, items: [] });
      else if (fresh.length > 0) {
        items.current = [...items.current, ...fresh].sort((a, b) => a.t - b.t);
        void saveHighlights(noteId, fresh).then((res) => {
          if (res.ok) {
            storeHighlightDoc(slug, { title, items: [] });
            return;
          }
          items.current = removeHighlights(items.current, fresh.map((h) => h.id));
          paint();
        });
      }
    }

    paint();
    if (settled.current !== (noteId ?? slug)) {
      settled.current = noteId ?? slug;
      heal();
      tidy();
    }
    document.addEventListener("selectionchange", onSelection);
    window.addEventListener("scroll", onSelection, { passive: true });
    window.addEventListener("resize", onSelection);
    root.addEventListener("click", onClick as EventListener);
    document.addEventListener("keydown", onKey);
    const dismiss = (e: MouseEvent) => {
      if (!(e.target as Element).closest("[data-highlight-popup]")) setFloat((f) => (f?.kind === "open" ? null : f));
    };
    document.addEventListener("mousedown", dismiss);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      announceRows(null);
      registerActions(null);
      window.clearTimeout(flashTimer);
      CSS.highlights.delete(FLASH);
      document.removeEventListener("selectionchange", onSelection);
      window.removeEventListener("scroll", onSelection);
      window.removeEventListener("resize", onSelection);
      root.removeEventListener("click", onClick as EventListener);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", dismiss);
      CSS.highlights.delete(NAME);
      CSS.highlights.delete(NOTED);
    };
  }, [slug, title, articleId, noteId, initial, toast]);

  const editing = float?.kind === "edit";
  useEffect(() => {
    const box = noteBox.current;
    if (!editing || !box) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length); // typing goes after the words that are already there
  }, [editing]);

  const lostNotes =
    lost.length > 0 && typeof document !== "undefined" ? document.getElementById(articleId) : null;
  const panel = lostNotes
    ? createPortal(
        <section aria-label="Notes without a place" data-hl-skip className="mt-10 border-t border-border pt-6 print:hidden">
          <h2 className="text-label font-semibold uppercase tracking-wide text-fg-muted">Notes whose passage is gone ({lost.length})</h2>
          <p className="mt-1 text-meta text-fg-muted">The text was changed, so these can no longer be shown in it. They stay here until you remove them.</p>
          <ul className="mt-4 space-y-3">
            {lost.map((h) => (
              <li key={h.id} className="rounded-xl bg-surface-2 p-3 text-meta">
                <p className="italic text-fg-muted">“{clip(h.quote, 160)}”</p>
                <NoteText text={h.note ?? ""} className="mt-1" />
                <button type="button" onClick={() => removeRef.current([h.id])} className="mt-2 font-semibold text-danger hover:underline">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>,
        lostNotes,
      )
    : null;

  const btn = "h-9 rounded-lg px-3 text-meta font-semibold shadow-lg animate-fade-in print:hidden";
  const card = "rounded-xl border border-border bg-surface p-3 text-meta shadow-lg animate-fade-in";
  const small = "h-8 rounded-lg px-3 text-meta font-semibold border border-border bg-surface text-fg hover:bg-surface-2";
  return (
    <>
      {panel}
      {float && (
        <div
          data-highlight-popup
          className="fixed z-50 w-max print:hidden"
          style={{ top: float.top, left: float.left }}
          // A long note near the foot of the window would run off it: the box goes above the line that was pressed, so that the
          // passage stays readable, and only when there is no room there either does it move up over it.
          ref={(box) => {
            if (!box) return;
            const height = box.offsetHeight;
            const above = float.top - 28 - height;
            const fits = float.top + height <= window.innerHeight - 8;
            box.style.top = `${fits ? float.top : above >= 8 ? above : Math.max(8, window.innerHeight - 8 - height)}px`;
            keepOnScreen(box);
          }}
        >
          {float.kind === "add" && (
            <div className="flex gap-2">
              <button
                type="button"
                title="Highlight (H)"
                // keep the text selected while the button is pressed
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addRef.current(float.start, float.end)}
                className={`${btn} bg-brand text-on-brand hover:bg-brand-hover`}
              >
                Highlight
              </button>
              <button
                type="button"
                title="Highlight and write a note"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => startNoteRef.current(float.start, float.end, { top: float.under, left: popupLeft(float.left) })}
                className={`${btn} border border-border bg-surface text-fg hover:bg-surface-2`}
              >
                Add note
              </button>
            </div>
          )}
          {float.kind === "open" && (
            <div className={`${card} ${float.rows.some((r) => r.note) ? "w-96" : "w-72"} max-w-[calc(100vw-1rem)] space-y-3`}>
              {float.rows.map((row) => (
                <div key={row.id} className="space-y-2">
                  {float.rows.length > 1 && <p className="italic text-fg-muted">“{clip(row.quote, 60)}”</p>}
                  {row.note && <NoteText text={row.note} className="max-h-[min(20rem,45dvh)] overflow-y-auto" />}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => editNoteRef.current(row.id, { top: float.top, left: float.left })} className={small}>
                      {row.note ? "Edit note" : "Add note"}
                    </button>
                    <button type="button" onClick={() => removeRef.current([row.id])} className={small}>
                      Remove highlight
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {float.kind === "edit" && (
            <form
              method="post"
              className={`${card} w-96 max-w-[calc(100vw-1rem)] space-y-2`}
              onSubmit={(e) => {
                e.preventDefault();
                saveNoteRef.current(float);
              }}
            >
              <p className="truncate text-label text-fg-muted" title={float.quote}>
                “{clip(float.quote, 80)}”
              </p>
              <Textarea
                ref={noteBox}
                aria-label="Note"
                rows={7}
                maxLength={MAX_NOTE}
                placeholder="What it means, a question, a link… (**bold**, `code` and - lists work)"
                value={float.text}
                className="min-h-20 text-meta"
                onChange={(e) => {
                  const text = e.target.value;
                  setFloat((f) => (f?.kind === "edit" ? { ...f, text } : f));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    saveNoteRef.current(float);
                  }
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-label text-fg-muted">
                  {float.text.length}/{MAX_NOTE}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setFloat(null)} className={small}>
                    Cancel
                  </button>
                  <button type="submit" className="h-8 rounded-lg bg-brand px-3 text-meta font-semibold text-on-brand hover:bg-brand-hover">
                    Save
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </>
  );
}
