import { useSyncExternalStore } from "react";

/**
 * Focus mode: the page shows the article and nothing else (no site header, contents, series, related posts). It is a
 * data-focus attribute on <html> that the CSS reacts to, and it is not remembered: every article opens normally.
 */
const ATTR = "data-focus";
const listeners = new Set<() => void>();

const isOn = () => document.documentElement.hasAttribute(ATTR);

export function setFocusMode(on: boolean) {
  if (on === isOn()) return;
  if (on) document.documentElement.setAttribute(ATTR, "");
  else document.documentElement.removeAttribute(ATTR);
  listeners.forEach((l) => l());
}

export const toggleFocusMode = () => setFocusMode(!isOn());

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export const useFocusMode = (): boolean => useSyncExternalStore(subscribe, isOn, () => false);
