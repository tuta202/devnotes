"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { highlightSelection } from "@/components/highlight-count";
import { countWords, DOC_NAV_CLOSED_ATTR, DOC_WIDE, findInText } from "@/lib/doc-view";
import { collectPieces, supported } from "@/lib/highlight-dom";
import { joinPieces, resolveOffset } from "@/lib/highlights";
import { setFocusMode } from "@/lib/use-focus-mode";
import { docViewActive, setDocNav, setDocView, useDocNavOpen, useDocViewActive } from "@/lib/use-doc-view";
import { MAX_ZOOM, MIN_ZOOM, StatusBar, TopBar } from "./chrome";
import { NavPane, type Heading, type Match, type PaneTab } from "./nav-pane";
import { useDisguise } from "./use-disguise";
import "./doc-view.css";

/** The width of the page (8.5in) and of the pane, as in doc-view.css. */
const PAGE = 816;
const PANE = 315;
/** A heading this close to the top of the window counts as the one being read. */
const READING = 160;
const AROUND = 32;

/** What Word would call the style of the text the cursor is in. */
const STYLES: Record<string, { name: string; font: string; size: number }> = {
  H1: { name: "Title", font: "Aptos Display…", size: 28 },
  H2: { name: "Heading 1", font: "Aptos Display…", size: 20 },
  H3: { name: "Heading 2", font: "Aptos Display…", size: 16 },
  H4: { name: "Heading 3", font: "Aptos Display…", size: 14 },
};
const NORMAL = { name: "Normal", font: "Aptos", size: 12 };

/** The title and the text, the two parts of the article that make the document. */
const documentParts = (articleId: string) => [...document.querySelectorAll(`#${articleId} > header > h1, #${articleId} > .prose`)];

function clearFound() {
  if (!supported()) return;
  CSS.highlights.delete("doc-find");
  CSS.highlights.delete("doc-find-current");
}

/** Scrolls to the words themselves (a long paragraph is taller than the window), inside a wide code block or table as well. */
function bringIntoView(range: Range) {
  const zoom = Number(document.documentElement.style.getPropertyValue("--doc-zoom")) || 1;
  for (let box = range.startContainer.parentElement; box && box !== document.body; box = box.parentElement) {
    if (box.scrollWidth <= box.clientWidth + 1) continue;
    const word = range.getBoundingClientRect();
    const around = box.getBoundingClientRect();
    if (word.left < around.left || word.right > around.right) box.scrollLeft += (word.left - around.left) / zoom - box.clientWidth / 2;
  }
  const word = range.getBoundingClientRect();
  const left = document.documentElement.hasAttribute(DOC_NAV_CLOSED_ATTR) ? 0 : PANE;
  const right = document.documentElement.clientWidth;
  window.scrollBy({
    top: word.top - window.innerHeight / 2,
    left: word.left < left || word.right > right ? word.left - left - 40 : 0,
    behavior: "instant",
  });
}

/** The reading page as a document in a word processor in the browser (Ctrl+` or the button in the header). The article is the one the
 *  page already has, so highlights, notes and diagrams work as usual; only the window around it and its look change (doc-view.css). */
export function DocView({ articleId }: { articleId: string }) {
  const active = useDocViewActive();
  const navOpen = useDocNavOpen();
  const [chosenZoom, setChosenZoom] = useState<number | null>(null);
  const [zoom, setZoom] = useState(100);
  const [words, setWords] = useState<number | null>(null);
  const [headings, setHeadings] = useState<Heading[] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [tab, setTab] = useState<PaneTab>("headings");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [at, setAt] = useState(0);
  const [findAsked, setFindAsked] = useState(0);
  const [style, setStyle] = useState(NORMAL);
  const ranges = useRef<Range[]>([]);
  // the heading last clicked: one near the end of the document cannot be scrolled to the top
  const picked = useRef<string | null>(null);
  const caret = useRef<HTMLDivElement>(null);
  const caretAt = useRef<Range | null>(null);
  useDisguise(active);

  const openFind = useCallback(() => {
    setDocNav(true);
    setTab("find");
    setFindAsked((n) => n + 1);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey && !e.altKey && !e.metaKey && e.code === "Backquote") {
        if (!window.matchMedia(DOC_WIDE).matches) return;
        e.preventDefault();
        setDocView(!docViewActive());
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "f" || e.key === "F") && docViewActive()) {
        e.preventDefault();
        openFind();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openFind]);

  // What the window says about the document, read from the page once it is on screen.
  useEffect(() => {
    if (!active) return;
    setFocusMode(false);
    const frame = requestAnimationFrame(() => {
      const parts = documentParts(articleId);
      setWords(countWords(joinPieces(parts.flatMap(collectPieces)).text));
      setHeadings(
        [...document.querySelectorAll<HTMLElement>(`#${articleId} > .prose :is(h1, h2, h3, h4)[id]`)].map((h) => ({
          id: h.id,
          level: Number(h.tagName[1]) === 1 ? 1 : Number(h.tagName[1]) - 1, // "##" is Heading 1, as the title is the Title
          text: joinPieces(collectPieces(h)).text.trim(),
        })),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [active, articleId]);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    function update() {
      frame = 0;
      let found: string | null = null;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      for (const h of headings ?? []) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top <= READING) found = h.id;
      }
      // at the end, the one clicked stays marked while it is further down than what has reached the top
      const place = (id: string | null) => headings?.findIndex((h) => h.id === id) ?? -1;
      setCurrent(atEnd && place(picked.current) > place(found) ? picked.current : (found ?? headings?.[0]?.id ?? null));
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [active, headings]);

  // ---- the cursor: a document shows where one is in it ----
  const drawCaret = useCallback(() => {
    const line = caret.current;
    if (!line) return;
    const rect = caretAt.current?.getClientRects()[0];
    line.hidden = !rect;
    if (!rect) return;
    line.style.left = `${rect.left + window.scrollX}px`;
    line.style.top = `${rect.top + window.scrollY}px`;
    line.style.height = `${rect.height}px`;
  }, []);

  useEffect(() => {
    if (!active) return;
    const article = document.getElementById(articleId);
    if (!article) return;
    function place(node: Node, offset: number) {
      const range = document.createRange();
      range.setStart(node, offset);
      caretAt.current = range;
      const block = node.parentElement?.closest("h1, h2, h3, h4, p, li, pre, td, th");
      setStyle(STYLES[block?.tagName ?? ""] ?? NORMAL);
      drawCaret();
    }
    const frame = requestAnimationFrame(() => {
      const first = documentParts(articleId).flatMap(collectPieces)[0];
      if (first && !caretAt.current) place(first.node, 0);
    });
    function onClick(e: MouseEvent) {
      if (!window.getSelection()?.isCollapsed || (e.target as Element).closest("a, button")) return;
      const spot = document.caretPositionFromPoint?.(e.clientX, e.clientY);
      const range = spot ? null : document.caretRangeFromPoint?.(e.clientX, e.clientY);
      const node = spot?.offsetNode ?? range?.startContainer;
      if (node?.nodeType === Node.TEXT_NODE && article?.contains(node)) place(node, spot?.offset ?? range?.startOffset ?? 0);
    }
    // selected words take the cursor's place
    function onSelection() {
      if (window.getSelection()?.isCollapsed === false) caret.current?.setAttribute("hidden", "");
      else drawCaret();
    }
    document.addEventListener("selectionchange", onSelection);
    // the page changes size with the window, the pane, the zoom and late pictures
    const resized = new ResizeObserver(drawCaret);
    resized.observe(article);
    resized.observe(document.body);
    article.addEventListener("click", onClick);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      document.removeEventListener("selectionchange", onSelection);
      article.removeEventListener("click", onClick);
    };
  }, [active, articleId, drawCaret]);

  // ---- zoom ----
  const fit = useCallback(() => {
    const room = document.documentElement.clientWidth - (document.documentElement.hasAttribute(DOC_NAV_CLOSED_ATTR) ? 0 : PANE) - AROUND;
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor((room / PAGE) * 100)));
  }, []);

  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    function apply() {
      // until a size is picked: 100 %, or less when the page does not fit
      const percent = chosenZoom ?? Math.min(100, fit());
      setZoom(percent);
      root.style.setProperty("--doc-zoom", String(percent / 100));
      root.style.setProperty("--doc-max", "none");
      requestAnimationFrame(drawCaret);
    }
    const frame = requestAnimationFrame(apply);
    window.addEventListener("resize", apply);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", apply);
      root.style.removeProperty("--doc-zoom");
      root.style.removeProperty("--doc-max");
    };
  }, [active, chosenZoom, navOpen, fit, drawCaret]);

  // ---- find ----
  const show = useCallback((index: number) => {
    setAt(index);
    const range = ranges.current[index];
    if (!range || !supported()) return;
    const mark = new Highlight(range);
    mark.priority = 3;
    CSS.highlights.set("doc-find-current", mark);
    bringIntoView(range);
  }, []);

  function find(next: string) {
    setQuery(next);
    if (next) setTab("find");
    clearFound();
    const pieces = documentParts(articleId).flatMap(collectPieces);
    const { text, starts } = joinPieces(pieces);
    const lengths = pieces.map((p) => p.text.length);
    const found: Match[] = [];
    ranges.current = [];
    for (const [start, end] of findInText(text, next)) {
      const a = resolveOffset(starts, lengths, start, "start");
      const b = resolveOffset(starts, lengths, end, "end");
      if (!a || !b) continue;
      const range = document.createRange();
      range.setStart(pieces[a.index].node, a.offset);
      range.setEnd(pieces[b.index].node, b.offset);
      ranges.current.push(range);
      const around = (s: string) => s.replace(/\s+/g, " ");
      found.push({ before: around(text.slice(Math.max(0, start - 30), start)), hit: text.slice(start, end), after: around(text.slice(end, end + 40)) });
    }
    setMatches(found);
    if (!found.length || !supported()) {
      setAt(0);
      return;
    }
    const all = new Highlight(...ranges.current);
    all.priority = 2;
    CSS.highlights.set("doc-find", all);
    show(0);
  }

  // a search leaves with the view and with the page
  useEffect(() => {
    if (!active) return;
    return () => {
      clearFound();
      ranges.current = [];
      setQuery("");
      setMatches([]);
      setAt(0);
    };
  }, [active]);

  function goToHeading(id: string) {
    picked.current = id;
    setCurrent(id);
    document.getElementById(id)?.scrollIntoView();
  }

  return (
    <div className="doc-app">
      <TopBar onClose={() => setDocView(false)} onFind={openFind} onHighlight={highlightSelection} style={style} />
      <NavPane
        open={navOpen}
        onOpen={setDocNav}
        tab={tab}
        onTab={setTab}
        headings={headings}
        current={current}
        onHeading={goToHeading}
        query={query}
        onQuery={find}
        matches={matches}
        at={at}
        onAt={show}
        findAsked={findAsked}
      />
      <StatusBar words={words} zoom={zoom} onZoom={setChosenZoom} onFit={() => setChosenZoom(fit())} />
      <div ref={caret} className="doc-caret" hidden aria-hidden />
    </div>
  );
}
