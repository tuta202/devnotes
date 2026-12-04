/** Notes that share tags with the current one, the ones sharing most first (then the newest), without the current note or any in `exclude`. */
export function rankRelated<T extends { slug: string; tags: string[]; published_at: string | null }>(
  current: { slug: string; tags: string[] },
  candidates: T[],
  { limit = 3, exclude = [] }: { limit?: number; exclude?: string[] } = {},
): T[] {
  const mine = new Set(current.tags.map((t) => t.toLowerCase()));
  const skip = new Set([current.slug, ...exclude]);
  return candidates
    .filter((n) => !skip.has(n.slug))
    .map((n) => ({ n, shared: n.tags.filter((t) => mine.has(t.toLowerCase())).length }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || (b.n.published_at ?? "").localeCompare(a.n.published_at ?? "") || a.n.slug.localeCompare(b.n.slug))
    .slice(0, limit)
    .map((x) => x.n);
}

/** Slugs of the notes a Markdown text links to with an ordinary link such as [text](/p/some-slug) ([[wiki links]] are turned into these first). */
export function internalNoteSlugs(md: string, max = 40): string[] {
  const found = new Set<string>();
  for (const m of md.matchAll(/\]\(\/p\/([a-z0-9][a-z0-9-]*)(?:[#?][^)\s]*)?\)/g)) {
    found.add(m[1]);
    if (found.size >= max) break;
  }
  return [...found];
}
