"use client";

import { useEffect, useRef } from "react";

/**
 * While `active`, leaving the page asks first. Closing the tab or reloading is covered by the browser's own question; a click on a link
 * inside the app is not (the page does not reload, so the browser never asks), so it is asked here. The back button is not covered.
 *
 * `active` is a boolean, or a function that is asked at the moment of leaving (for work kept in a ref, which does not re-render).
 */
export function useLeaveWarning(active: boolean | (() => boolean), message: string) {
  const latest = useRef(active);
  useEffect(() => {
    latest.current = active;
  });
  const listening = active !== false; // a function is always listened for; it answers when asked

  useEffect(() => {
    if (!listening) return;
    const isActive = () => (typeof latest.current === "function" ? latest.current() : latest.current);
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!isActive()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return; // opens elsewhere: this page stays
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return; // a real page load: the browser asks
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // the same page (an anchor)
      if (!isActive()) return;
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
  }, [listening, message]);
}
