/** Server-safe part of the reading preferences (the root layout imports this one; the hook lives in use-reading-prefs.ts, client only). */
export const READ_PREFS_KEY = "read-prefs";

export const FONTS = ["sans", "serif"] as const;
export const WIDTHS = ["normal", "narrow"] as const;
export const LEADINGS = ["normal", "relaxed"] as const;

export type ReadPrefs = { font: (typeof FONTS)[number]; width: (typeof WIDTHS)[number]; leading: (typeof LEADINGS)[number] };
export const DEFAULT_READ_PREFS: ReadPrefs = { font: "serif", width: "normal", leading: "normal" };

const pick = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T => (allowed as readonly unknown[]).includes(value) ? (value as T) : fallback;

/** The stored value (JSON) as preferences; anything unreadable or hand-edited falls back to the default for that part. */
export function parseReadPrefs(raw: string | null | undefined): ReadPrefs {
  let o: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) o = parsed as Record<string, unknown>;
  } catch {
    /* not JSON: use the defaults */
  }
  return { font: pick(FONTS, o.font, DEFAULT_READ_PREFS.font), width: pick(WIDTHS, o.width, "normal"), leading: pick(LEADINGS, o.leading, "normal") };
}

export const isDefaultReadPrefs = (p: ReadPrefs) => p.font === DEFAULT_READ_PREFS.font && p.width === "normal" && p.leading === "normal";

/** Runs in <head> before the first paint so an article never shows the default look first and then jumps to the chosen one. */
export const readPrefsInitScript = `(function(){try{var o=JSON.parse(localStorage.getItem("${READ_PREFS_KEY}")||"{}"),d=document.documentElement,a={font:["sans"],width:["narrow"],leading:["relaxed"]};for(var k in a)if(a[k].indexOf(o[k])>-1)d.setAttribute("data-read-"+k,o[k])}catch(e){}})();`;
