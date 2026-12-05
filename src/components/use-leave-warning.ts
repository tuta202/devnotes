"use client";

import { useEffect } from "react";

/**
 * While `active`, leaving the page asks first. Closing the tab or reloading is covered by the browser's own question; a click on a link
 * inside the app is not (the page does not reload, so the browser never asks), so it is asked here. The back button is not covered.
 */
export function useLeaveWarning(active: boolean, message: string) {
  useEffect(() => {
    if (!active) return;
    const beforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return; // opens elsewhere: this page stays
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return; // a real page load: the browser asks
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // the same page (an anchor)
      if (!window.confirm(message)) {
        e.preventDefault();
        e.stopPropagation(); // before the router sees the click
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [active, message]);
}
