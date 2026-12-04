import { useSyncExternalStore } from "react";
import { DEFAULT_READ_PREFS, READ_PREFS_KEY, parseReadPrefs, type ReadPrefs } from "@/lib/reading-prefs";

/** The reading look chosen on this device (localStorage "read-prefs"), applied as data-read-* attributes on <html>; the CSS reacts to them. */
const listeners = new Set<() => void>();
let current: ReadPrefs | null = null; // also the fallback when localStorage is not available

function read(): ReadPrefs {
  if (current) return current;
  try {
    current = parseReadPrefs(window.localStorage.getItem(READ_PREFS_KEY));
  } catch {
    current = DEFAULT_READ_PREFS;
  }
  return current;
}

function apply(p: ReadPrefs) {
  const root = document.documentElement;
  (["font", "width", "leading"] as const).forEach((k) => {
    if (p[k] === DEFAULT_READ_PREFS[k]) root.removeAttribute(`data-read-${k}`);
    else root.setAttribute(`data-read-${k}`, p[k]);
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === READ_PREFS_KEY || e.key === null) {
      current = null;
      apply(read());
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function setReadPrefs(next: ReadPrefs) {
  current = next;
  try {
    window.localStorage.setItem(READ_PREFS_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: the look still applies until the page is closed */
  }
  apply(next);
  listeners.forEach((l) => l());
}

/** Changes some of the preferences, on top of what is current right now (not what a button last saw when it was drawn). */
export function updateReadPrefs(patch: Partial<ReadPrefs>) {
  setReadPrefs({ ...read(), ...patch });
}

export function useReadPrefs(): ReadPrefs {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_READ_PREFS);
}
