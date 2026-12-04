/** The reading list ("Save for later"): a few fields per article, kept in localStorage on this device. Pure logic; the hook is in use-saved.ts. */
export type SavedItem = { slug: string; title: string; t: number };

export const SAVED_KEY = "devnotes:saved";
const MAX_SAVED = 200;

/** The stored value (JSON) as a list, newest first; entries that are not well-formed are dropped. */
export function parseSaved(raw: string | null | undefined): SavedItem[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    const seen = new Set<string>();
    const out: SavedItem[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const { slug, title, t } = x as Record<string, unknown>;
      if (typeof slug !== "string" || !slug || slug.length > 200 || seen.has(slug) || typeof title !== "string" || typeof t !== "number" || !Number.isFinite(t)) continue;
      seen.add(slug);
      out.push({ slug, title: title.slice(0, 300), t });
    }
    return out.sort((a, b) => b.t - a.t).slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

export const isSaved = (list: SavedItem[], slug: string) => list.some((i) => i.slug === slug);

/** Saves the article if it is not in the list, removes it if it is. */
export function toggleSaved(list: SavedItem[], item: SavedItem): SavedItem[] {
  return isSaved(list, item.slug) ? list.filter((i) => i.slug !== item.slug) : [item, ...list].slice(0, MAX_SAVED);
}
