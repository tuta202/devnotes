"use client";

import { useEffect, useRef } from "react";

/**
 * While `active`, leaving the page asks first. Closing the tab or reloading is covered by the browser's own question; a click on a link
 * inside the app is not (the page does not reload, so the browser never asks), so it is asked here. So is the browser's back / forward
 * button when it only steps between pages of this app: the Navigation API lets us cancel that step. A browser without that API does not
 * ask for the back button (everything else above still works); stepping back to a page of another site is the browser's own question.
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
    // The back / forward button between two pages of this app is a "traverse" that the page may cancel (it cannot when it would leave the
    // document, which the browser asks about itself, and not without a recent click or key press of the person).
    const navigation = (window as unknown as { navigation?: EventTarget }).navigation;
    const onNavigate = (e: Event) => {
      const n = e as Event & { navigationType?: string; cancelable?: boolean; destination?: { url?: string } };
      if (n.navigationType !== "traverse" || !n.cancelable || !isActive()) return;
      const to = n.destination?.url ? new URL(n.destination.url) : null;
      if (to && to.origin === window.location.origin && to.pathname === window.location.pathname && to.search === window.location.search) return; // only an anchor
      if (!window.confirm(message)) n.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [listening, message]);
}
