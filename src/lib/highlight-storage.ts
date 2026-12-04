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

/** Every article that has highlights on this device, newest highlight first. */
export function listHighlightDocs(): { slug: string; doc: HighlightDoc }[] {
  const out: { slug: string; doc: HighlightDoc }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(HIGHLIGHT_KEY_PREFIX)) continue;
      const slug = key.slice(HIGHLIGHT_KEY_PREFIX.length);
      const doc = parseHighlightDoc(localStorage.getItem(key));
      if (doc.items.length > 0) out.push({ slug, doc });
    }
  } catch {
    /* storage blocked: nothing to list */
  }
  const latest = (d: HighlightDoc) => Math.max(...d.items.map((h) => h.t));
  return out.sort((a, b) => latest(b.doc) - latest(a.doc));
}
