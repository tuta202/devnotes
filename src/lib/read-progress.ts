/** Where this device stopped reading each article (localStorage), shared by the article's "Continue reading" offer and the Saved page. */
const KEY = (slug: string) => `devnotes:read:${slug}`;
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
/** Positions this close to the start or end are not worth remembering. */
export const MIN_PROGRESS = 0.05;
export const MAX_PROGRESS = 0.95;

export function readPosition(slug: string): number | null {
  try {
    const raw = localStorage.getItem(KEY(slug));
    if (!raw) return null;
    const { r, t } = JSON.parse(raw) as { r?: unknown; t?: unknown };
    if (typeof r !== "number" || typeof t !== "number" || Date.now() - t > MAX_AGE_MS) {
      localStorage.removeItem(KEY(slug));
      return null;
    }
    return r > MIN_PROGRESS && r < MAX_PROGRESS ? r : null;
  } catch {
    return null;
  }
}

export function savePosition(slug: string, r: number) {
  try {
    if (r > MIN_PROGRESS && r < MAX_PROGRESS) localStorage.setItem(KEY(slug), JSON.stringify({ r, t: Date.now() }));
    else localStorage.removeItem(KEY(slug));
  } catch {
    /* storage blocked or full: reading still works, the position is just not kept */
  }
}
