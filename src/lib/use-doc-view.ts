import { useSyncExternalStore } from "react";
import { DOC_ATTR, DOC_NAV_CLOSED_ATTR, DOC_NAV_KEY, DOC_VIEW_KEY, DOC_WIDE } from "@/lib/doc-view";

const listeners = new Set<() => void>();

const root = () => document.documentElement;

/** Chosen and shown: chosen on a narrow window, the page looks as usual. */
export const docViewActive = () => root().hasAttribute(DOC_ATTR) && window.matchMedia(DOC_WIDE).matches;

function set(attr: string, present: boolean, key: string, value: string | null) {
  if (present) root().setAttribute(attr, "");
  else root().removeAttribute(attr);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* no storage: the choice holds for this visit */
  }
  listeners.forEach((l) => l());
}

export const setDocView = (on: boolean) => set(DOC_ATTR, on, DOC_VIEW_KEY, on ? "1" : null);
export const setDocNav = (open: boolean) => set(DOC_NAV_CLOSED_ATTR, !open, DOC_NAV_KEY, open ? null : "0");

function subscribe(cb: () => void) {
  listeners.add(cb);
  const wide = window.matchMedia(DOC_WIDE);
  wide.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    wide.removeEventListener("change", cb);
  };
}

export const useDocViewActive = (): boolean => useSyncExternalStore(subscribe, docViewActive, () => false);
export const useDocNavOpen = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => !root().hasAttribute(DOC_NAV_CLOSED_ATTR),
    () => true,
  );
