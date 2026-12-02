/** The page number from `?page=`: a whole number from 1, anything else (missing, text, 0, negative, huge) is page 1. */
export function parsePage(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1;
}

/** How many pages `total` rows make. There is always at least one (an empty list is still page 1). */
export const pageCount = (total: number, size: number) => Math.max(1, Math.ceil(Math.max(0, total) / size));

/** The page to show: a page past the end falls back to the last one (rows may have been removed since the link was made). */
export const clampPage = (page: number, pages: number) => Math.min(Math.max(1, page), Math.max(1, pages));

/** Zero-based row offset for a page. */
export const offsetOf = (page: number, size: number) => (page - 1) * size;

/**
 * The page numbers to show as links: the first, the last and the ones around the current page, with `null` where
 * pages are left out ("…"). Up to 7 pages are all shown. A gap of a single page shows that page instead of "…".
 */
export function pageWindow(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => keep.add(n));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((n) => keep.add(n));
  const sorted = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev === 2) out.push(prev + 1);
    else if (prev !== undefined && n - prev > 2) out.push(null);
    out.push(n);
  });
  return out;
}
