/** The address parameter that narrows the post list to the posts the person has read, or has not read yet. */
export const READ_PARAM = "read";

export type ReadFilter = "read" | "unread";

/** Only the exact values `read` and `unread` narrow the list; anything else (or nothing) shows every post. */
export function parseReadParam(value: string | string[] | undefined): ReadFilter | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "read" || v === "unread" ? v : undefined;
}

/** Whether a post passes the filter (the same rule the database applies, for the places that filter in the app). */
export function passesReadFilter(read: boolean, filter: ReadFilter | undefined): boolean {
  return filter === undefined || (filter === "read" ? read : !read);
}

/** How much of the notebook has been read: a whole percentage for a bar, and the words for a person and a screen reader. */
export function readProgress(read: number, total: number): { percent: number; label: string } {
  const all = Math.max(0, Math.floor(total));
  const done = Math.min(all, Math.max(0, Math.floor(read)));
  const percent = all === 0 ? 0 : Math.round((done / all) * 100);
  const label = all > 0 && done === all ? (all === 1 ? "Read" : `All ${all} read`) : `${done} of ${all} read`;
  return { percent, label };
}
