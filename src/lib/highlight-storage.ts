import { HIGHLIGHT_KEY_PREFIX, parseHighlightDoc, type HighlightDoc } from "@/lib/highlights";

/** Highlights live in localStorage, one entry per article: they belong to this device and browser, not to an account. */
export function loadHighlightDoc(slug: string): HighlightDoc {
  try {
    return parseHighlightDoc(localStorage.getItem(HIGHLIGHT_KEY_PREFIX + slug));
  } catch {
    return { title: "", items: [] };
  }
}

/** Saves the document, or forgets the article when no highlight is left. Returns false when the browser refused to store it. */
export function storeHighlightDoc(slug: string, doc: HighlightDoc): boolean {
  try {
    if (doc.items.length === 0) localStorage.removeItem(HIGHLIGHT_KEY_PREFIX + slug);
    else localStorage.setItem(HIGHLIGHT_KEY_PREFIX + slug, JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}

const LOST_KEY_PREFIX = "devnotes:hl-lost:";

/** When this browser first saw each highlight of an article missing (see trackLost). */
export function loadLostSince(key: string): Record<string, number> {
  try {
    const o: unknown = JSON.parse(localStorage.getItem(LOST_KEY_PREFIX + key) ?? "null");
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const out: Record<string, number> = {};
    for (const [id, at] of Object.entries(o)) if (typeof at === "number" && Number.isFinite(at) && Object.keys(out).length < 200) out[id] = at;
    return out;
  } catch {
    return {};
  }
}

export function storeLostSince(key: string, since: Record<string, number>): void {
  try {
    if (Object.keys(since).length === 0) localStorage.removeItem(LOST_KEY_PREFIX + key);
    else localStorage.setItem(LOST_KEY_PREFIX + key, JSON.stringify(since));
  } catch {
    /* storage blocked: the tidying simply starts again next time */
  }
}
