/** The address parameter that narrows the list to bookmarked posts: `?bookmarked=1`. Anything else (or nothing) means "all posts". */
export const BOOKMARKED_PARAM = "bookmarked";

/** Whether a `bookmarked` address parameter asks for the bookmarked posts only. Only the exact value "1" does. */
export function parseBookmarkedParam(value: string | string[] | undefined): boolean {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "1";
}

/** The value the database stores for a bookmark that is on (when it was made) or off (null). */
export function bookmarkValue(on: boolean, now: Date = new Date()): string | null {
  return on ? now.toISOString() : null;
}
