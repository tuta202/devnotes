import { useSyncExternalStore } from "react";
import { SAVED_KEY, parseSaved, toggleSaved, type SavedItem } from "@/lib/saved";

/** The reading list of this device. Same shape as use-reading-prefs: one cached value, listeners, and the storage event for other tabs. */
const listeners = new Set<() => void>();
const EMPTY: SavedItem[] = [];
let current: SavedItem[] | null = null; // also the fallback when localStorage is not available

function read(): SavedItem[] {
  if (current) return current;
  try {
    current = parseSaved(window.localStorage.getItem(SAVED_KEY));
  } catch {
    current = EMPTY;
  }
  return current;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SAVED_KEY || e.key === null) {
      current = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function write(next: SavedItem[]) {
  current = next;
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: the list holds until the page is closed */
  }
  listeners.forEach((l) => l());
}

export function toggleSavedNote(item: Omit<SavedItem, "t">) {
  write(toggleSaved(read(), { ...item, t: Date.now() }));
}

export function removeSavedNote(slug: string) {
  write(read().filter((i) => i.slug !== slug));
}

export function useSavedList(): SavedItem[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
