import { useEffect } from "react";
import { DOC_NAME } from "@/lib/doc-view";

/** A page with lines of text, drawn here (no product's own icon). */
const ICON =
  "data:image/svg+xml," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="3" y="3" width="26" height="26" rx="4" fill="#185abd"/><path d="M9 10h14M9 16h14M9 22h9" stroke="#fff" stroke-width="2.5"/></svg>');

const FILE = `${DOC_NAME}.docx`;

/** While the doc view is on, the browser tab is called and looks like a document. Everything is put back when it goes off. */
export function useDisguise(active: boolean) {
  useEffect(() => {
    if (!active) return;
    // the page's own name and icons: Next puts them back when the route refreshes or a post arrives, and they are kept for
    // when the view goes off
    let own = document.title;
    const icons = new Map<HTMLLinkElement, string>();
    const hide = () => {
      if (document.title !== FILE) {
        own = document.title;
        document.title = FILE;
      }
      for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')) {
        const href = link.getAttribute("href") ?? "";
        if (href === ICON) continue;
        icons.set(link, href);
        link.setAttribute("href", ICON);
      }
    };
    hide();
    const watch = new MutationObserver(hide);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["href"] });
    return () => {
      watch.disconnect();
      // already another page's title: leave it (after Back, Next has set it before this runs)
      if (document.title === FILE) document.title = own;
      icons.forEach((href, link) => link.setAttribute("href", href));
    };
  }, [active]);
}
