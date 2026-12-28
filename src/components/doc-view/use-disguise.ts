import { useLayoutEffect } from "react";
import { holdTab } from "@/lib/doc-view";

/** While the doc view is on, the browser tab is called and looks like a document. Everything is put back when it goes off.
 *  Before the paint, so that a move to another post never shows its name. */
export function useDisguise(active: boolean) {
  useLayoutEffect(() => {
    if (active) return holdTab();
  }, [active]);
}
