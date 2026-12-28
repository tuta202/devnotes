/** Server-safe part of the doc view (the root layout imports this one; the hook lives in use-doc-view.ts, client only). */
export const DOC_VIEW_KEY = "doc-view";
export const DOC_NAV_KEY = "doc-view-nav";

/** On <html> while the view is chosen. The CSS that reacts to it also wants a reading page and a wide window. */
export const DOC_ATTR = "data-doc";
export const DOC_NAV_CLOSED_ATTR = "data-doc-nav-closed";
/** A desk disguise: a phone screen would not pass for a word processor. The same width is in components/doc-view/doc-view.css. */
export const DOC_WIDE = "(min-width: 1024px)";

/** What the browser tab and the title bar call the file while the view is on. */
export const DOC_NAME = "Document1";

const DOC_FILE = `${DOC_NAME}.docx`;
/** A page with lines of text, drawn here (no product's own icon). */
const DOC_ICON =
  "data:image/svg+xml," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="3" y="3" width="26" height="26" rx="4" fill="#185abd"/><path d="M9 10h14M9 16h14M9 22h9" stroke="#fff" stroke-width="2.5"/></svg>');

/**
 * Calls the tab a document, by name and icon, until the returned function is called. The page's own are kept as they come (Next
 * sets them again when a route refreshes or a post arrives) and put back then. The head script is made from this function's
 * source, so it must use nothing from outside itself.
 */
function disguiseTab(file: string, icon: string): () => void {
  let own = document.title;
  const icons = new Map<Element, string>();
  const hide = () => {
    const title = document.title;
    // "" is a title that has not arrived yet: writing one now would stand in front of it
    if (title && title !== file) {
      own = title;
      document.title = file;
    }
    document.querySelectorAll('link[rel~="icon"]').forEach((link) => {
      const href = link.getAttribute("href") ?? "";
      if (href === icon) return;
      icons.set(link, href);
      link.setAttribute("href", icon);
    });
  };
  hide();
  const watch = new MutationObserver(hide);
  // the whole document: a title that is streamed in late lands in the body
  watch.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["href"] });
  return () => {
    watch.disconnect();
    // already another page's title: leave it (after Back, Next has set it before this runs)
    if (document.title === file) document.title = own;
    icons.forEach((href, link) => link.setAttribute("href", href));
  };
}

declare global {
  interface Window {
    /** Set by the head script while it holds the tab's name, until the page's own code takes over. */
    docTab?: () => void;
  }
}

/** Calls the tab a document; returns what puts its own name back. After a full load the head script is already at it. */
export function holdTab(): () => void {
  const held = window.docTab;
  delete window.docTab;
  return held ?? disguiseTab(DOC_FILE, DOC_ICON);
}

/** The pages that have the view: a post of your own being read, and a shared one. */
const READING_PAGE = String.raw`^/(p/[^/]+|admin/[^/]+/read)/?$`;

/**
 * Runs in <head> before the first paint, so that the styles of the view apply from the start and a reading page's tab never
 * waits for the page's scripts to get its name. A page that turns out to have no view (not found) gets its own name back.
 */
export const docViewInitScript = `(function(){try{var d=document.documentElement;if(localStorage.getItem("${DOC_VIEW_KEY}")==="1")d.setAttribute("${DOC_ATTR}","");if(localStorage.getItem("${DOC_NAV_KEY}")==="0")d.setAttribute("${DOC_NAV_CLOSED_ATTR}","");if(d.hasAttribute("${DOC_ATTR}")&&matchMedia("${DOC_WIDE}").matches&&new RegExp(${JSON.stringify(READING_PAGE)}).test(location.pathname)){window.docTab=(${disguiseTab})(${JSON.stringify(DOC_FILE)},${JSON.stringify(DOC_ICON)});addEventListener("load",function(){if(window.docTab&&!document.querySelector(".doc-app")){window.docTab();delete window.docTab}})}}catch(e){}})();`;

/** Where `query` stands in `text` as [start, end] pairs, ignoring case (positions of the original text; matches do not overlap).
 *  Vietnamese typed with separate accent marks finds the joined letters and the other way round. */
export function findInText(text: string, query: string, max = 500): [number, number][] {
  if (!query.trim()) return [];
  const forms = [...new Set([query, query.normalize("NFC"), query.normalize("NFD")])];
  const pattern = new RegExp(forms.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "giu");
  const out: [number, number][] = [];
  for (let m = pattern.exec(text); m && out.length < max; m = pattern.exec(text)) out.push([m.index, m.index + m[0].length]);
  return out;
}

export const countWords = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
