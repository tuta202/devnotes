import { useSyncExternalStore } from "react";

/** A data-focus attribute on <html> that the CSS reacts to; not remembered between articles. */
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
