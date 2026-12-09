"use client";

import { useEffect, useRef, useState } from "react";
import { deleteHighlights, saveHighlights } from "@/app/admin/highlight-actions";
import { useToast } from "@/components/ui/toast";
import { loadHighlightDoc, loadLostSince, storeHighlightDoc, storeLostSince } from "@/lib/highlight-storage";
import { MAX_HIGHLIGHTS, addHighlight, findHighlight, joinPieces, makeHighlight, nextGeneration, removeHighlights, resolveOffset, trackLost, type Highlight } from "@/lib/highlights";

const NAME = "note-highlight";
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
type Floating = { kind: "add"; top: number; left: number; start: number; end: number } | { kind: "remove"; top: number; left: number; ids: string[] };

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
  // The list of highlights while they are synced (the database's copy as the page was loaded, plus what was changed here since).
  const items = useRef<Highlight[]>([]);
  const itemsFor = useRef<string | null>(null);
  const painted = useRef<Painted[]>([]);
  const settled = useRef<string | null>(null);
  // The effect owns the document listeners; the popup's buttons call its latest add/remove through these.
  const addRef = useRef<(start: number, end: number) => void>(() => {});
  const removeRef = useRef<(ids: string[]) => void>(() => {});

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
      for (const h of current()) {
        const at = locate(text, h);
        const s = at && resolveOffset(starts, lens, at.start, "start");
        const e = at && resolveOffset(starts, lens, at.end, "end");
        if (!s || !e) continue;
        const range = document.createRange();
        range.setStart(pieces[s.index].node, s.offset);
        range.setEnd(pieces[e.index].node, e.offset);
        next.push({ id: h.id, range });
      }
      painted.current = next;
      if (next.length) CSS.highlights.set(NAME, new Highlight(...next.map((p) => p.range)));
      else CSS.highlights.delete(NAME);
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
        if (made && id) swaps.push({ old: h, fresh: { ...made, id } });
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
        if (sel) setFloat({ kind: "add", ...place(sel.rect), start: sel.start, end: sel.end });
        else setFloat((f) => (f?.kind === "add" ? null : f));
      });
    }

    function onClick(e: MouseEvent) {
      if (!window.getSelection()?.isCollapsed || (e.target as Element).closest("a, button")) return;
      const ids = painted.current
        .filter(({ range }) => Array.from(range.getClientRects()).some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom))
        .map((p) => p.id);
      setFloat(ids.length ? { kind: "remove", top: e.clientY + 14, left: Math.min(window.innerWidth - 170, Math.max(8, e.clientX - 60)), ids } : null);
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

    function add(start: number, end: number) {
      if (!root) return;
      const { text } = joinPieces(collectPieces(root));
      const h = makeHighlight(text, start, end);
      if (!h) return;
      const before = current();
      const after = addHighlight(before, h);
      if (noteId !== undefined) {
        if (after !== before) {
          items.current = after;
          void saveHighlights(noteId, [h]).then((res) => {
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
    addRef.current = add;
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
      if (!(e.target as Element).closest("[data-highlight-popup]")) setFloat((f) => (f?.kind === "remove" ? null : f));
    };
    document.addEventListener("mousedown", dismiss);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", onSelection);
      window.removeEventListener("scroll", onSelection);
      window.removeEventListener("resize", onSelection);
      root.removeEventListener("click", onClick as EventListener);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", dismiss);
      CSS.highlights.delete(NAME);
    };
  }, [slug, title, articleId, noteId, initial, toast]);

  if (!float) return null;
  const btn = "h-9 rounded-lg px-3 text-meta font-semibold shadow-lg animate-fade-in print:hidden";
  return (
    <div data-highlight-popup className="fixed z-50 print:hidden" style={{ top: float.top, left: float.left }}>
      {float.kind === "add" ? (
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
      ) : (
        <button type="button" onClick={() => removeRef.current(float.ids)} className={`${btn} border border-border bg-surface text-fg hover:bg-surface-2`}>
          Remove highlight
        </button>
      )}
    </div>
  );
}
