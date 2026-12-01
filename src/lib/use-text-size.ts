import { useSyncExternalStore } from "react";
import { DEFAULT_TEXT_SCALE, TEXT_SCALE_KEY, parseTextScale } from "@/lib/text-size";

/** The article text size chosen on this device (localStorage "text-scale"), applied as the CSS variable --read-scale on <html>. */
const listeners = new Set<() => void>();
let memory: number | null = null; // used when localStorage is not available

function read(): number {
  if (memory !== null) return memory;
  try {
    return parseTextScale(window.localStorage.getItem(TEXT_SCALE_KEY));
  } catch {
    return DEFAULT_TEXT_SCALE;
  }
}

function apply(scale: number) {
  document.documentElement.style.setProperty("--read-scale", String(scale));
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === TEXT_SCALE_KEY || e.key === null) {
      memory = null;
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

export function setTextScale(scale: number) {
  memory = scale;
  try {
    window.localStorage.setItem(TEXT_SCALE_KEY, String(scale));
  } catch {
    /* storage blocked: the size still applies until the page is closed */
  }
  apply(scale);
  listeners.forEach((l) => l());
}

export function useTextScale(): number {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_TEXT_SCALE);
}
