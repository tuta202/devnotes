// The page side of highlights: which text of a rendered block is the reader's, what a selection covers, and where the small boxes go.
// The same file in cloud-cert-prep and devnotes (check:ui-sync compares them). The matching of words is in highlight-text.ts.

/** Text inside these is not the block's own words: formulas and diagrams are drawn apart from their source, buttons are controls, an image has a button around it. */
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

export type Piece = { node: Text; text: string; block: Element | null };

/** The text nodes of `root` that count, each with the block it belongs to. */
export function collectPieces(root: Element): Piece[] {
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

/** The part of a text node that a selection covers, or null. */
export function coveredPart(range: Range, node: Text): [number, number] | null {
  const len = node.length;
  const a = range.comparePoint(node, 0); // -1: this node starts before the range does
  const b = range.comparePoint(node, len); // 1: it ends after the range does
  if (b === -1 || a === 1) return null;
  const from = a === -1 ? range.startOffset : 0;
  const to = b === 1 ? range.endOffset : len;
  return to > from ? [from, to] : null;
}

/** The CSS Custom Highlight API: without it nothing is painted and nothing can be marked. */
export const supported = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

export const coarsePointer = () => window.matchMedia("(pointer: coarse)").matches;

const POPUP_WIDTH = 392; // the box of a note (w-96) and a margin
/** The left edge that keeps the box on the screen; on a phone, where it is narrower than this, the margin. */
export const popupLeft = (x: number) => Math.max(8, Math.min(window.innerWidth - POPUP_WIDTH, x));

const EDITOR_HEIGHT = 200;
/** Where the note editor goes for a selection: under it, or above it when there is no room below (so it never covers the words it is about). */
export const editorTop = (rect: { top: number; bottom: number }) => (rect.bottom + 8 + EDITOR_HEIGHT <= window.innerHeight ? rect.bottom + 8 : Math.max(8, rect.top - EDITOR_HEIGHT - 8));

export const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);
