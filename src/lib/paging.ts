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
