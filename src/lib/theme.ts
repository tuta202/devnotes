import { useSyncExternalStore } from "react";
import { THEME_KEY } from "@/lib/theme-init";

/**
 * Light, dark, or follow the device. The choice is remembered in this browser (localStorage "theme"); "system" is
 * stored as nothing at all. It is applied as `data-theme` on <html>, which globals.css reads; without the attribute the
 * device setting (prefers-color-scheme) decides.
 */
export type ThemeMode = "light" | "dark" | "system";

const KEY = THEME_KEY;

const listeners = new Set<() => void>();
let memory: ThemeMode | null = null; // used when localStorage is not available

function read(): ThemeMode {
  if (memory !== null) return memory;
  try {
    const t = window.localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) {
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

function apply(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", mode);
}

export function setThemeMode(mode: ThemeMode) {
  memory = mode;
  try {
    if (mode === "system") window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, mode);
  } catch {
    /* keep the in-memory choice for this visit */
  }
  apply(mode);
  listeners.forEach((l) => l());
}

export function useThemeMode() {
  return useSyncExternalStore(subscribe, read, () => "system" as ThemeMode);
}
