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

/** Runs in <head> before the first paint, so that the styles of the view apply from the start. The tab's title and icon follow when the page's scripts run. */
export const docViewInitScript = `(function(){try{var d=document.documentElement;if(localStorage.getItem("${DOC_VIEW_KEY}")==="1")d.setAttribute("${DOC_ATTR}","");if(localStorage.getItem("${DOC_NAV_KEY}")==="0")d.setAttribute("${DOC_NAV_CLOSED_ATTR}","")}catch(e){}})();`;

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
