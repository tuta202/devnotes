/** Most posts one bulk action (delete, make private, export) may touch. */
export const MAX_BULK = 500;
/** Ids sent to the database in one request: a long `in (...)` list would make the address too long. */
export const BULK_CHUNK = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The ids of a bulk request, without repeats; null when it is not a list of 1 to MAX_BULK post ids. */
export function parseNoteIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_BULK * 2) return null;
  const ids = new Set<string>();
  for (const v of raw) {
    if (typeof v !== "string" || !UUID.test(v)) return null;
    ids.add(v.toLowerCase());
  }
  return ids.size <= MAX_BULK ? [...ids] : null;
}

export function chunk<T>(items: readonly T[], size = BULK_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
