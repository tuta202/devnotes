/**
 * Drafts of the post editor, kept in this browser (localStorage) while the text has not been saved. A crash, a closed tab or a lost
 * connection then does not cost the text. The draft is only ever OFFERED back ("Restore draft"): it is never applied on its own,
 * because the note on the server may have changed since (another device, a restored version).
 *
 * Pure functions plus a few storage helpers that take the storage as a parameter, so they can be tested without a browser.
 */
import { NOTE_STATUSES, type NoteStatus } from "@/lib/note-schema";
import { parseTags } from "@/lib/text";

/** The fields of the editor, exactly as the form holds them (tags as typed, order as text). */
export type DraftFields = { title: string; slug: string; tags: string; excerpt: string; status: NoteStatus; content: string; series: string; order: string };

export type NoteDraft = { v: 1; savedAt: number; fields: DraftFields };

/** A draft older than this is dropped instead of offered. */
export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** The database refuses longer content, so a draft of more than this could never be saved anyway. */
const MAX_CONTENT = 200_000;
const KEY_PREFIX = "devnotes:draft:";

/** One draft per existing note, and one for the post that has not been created yet. */
export const draftKey = (noteId?: string) => `${KEY_PREFIX}${noteId ?? "new"}`;

/** What the editor compares to know whether anything changed: tags and numbers are normalised the way a save would. */
export const fieldsKey = (f: DraftFields) => JSON.stringify([f.title, f.slug, parseTags(f.tags), f.excerpt, f.status, f.content, f.series.trim(), f.order.trim()]);

/** A draft is worth keeping only when it differs from what the note is at the moment (and, for a new post, is not empty). */
export function isWorthKeeping(fields: DraftFields, base: DraftFields): boolean {
  return fieldsKey(fields) !== fieldsKey(base);
}

export const serializeDraft = (fields: DraftFields, now: number): string => JSON.stringify({ v: 1, savedAt: now, fields } satisfies NoteDraft);

const isString = (x: unknown): x is string => typeof x === "string";

/** The draft in a stored string, or null when it is missing, damaged, from another version, too old or too large. Never throws. */
export function parseDraft(raw: string | null | undefined, now: number): NoteDraft | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const d = data as { v?: unknown; savedAt?: unknown; fields?: unknown };
  if (d.v !== 1 || typeof d.savedAt !== "number" || !Number.isFinite(d.savedAt)) return null;
  if (now - d.savedAt > DRAFT_MAX_AGE_MS) return null;
  if (typeof d.fields !== "object" || d.fields === null) return null;
  const f = d.fields as Record<string, unknown>;
  if (![f.title, f.slug, f.tags, f.excerpt, f.content, f.series, f.order].every(isString)) return null;
  if (!(NOTE_STATUSES as readonly string[]).includes(f.status as string)) return null;
  if ((f.content as string).length > MAX_CONTENT) return null;
  return { v: 1, savedAt: d.savedAt, fields: f as unknown as DraftFields };
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The browser's storage, or null where it is missing or blocked (private window, site data blocked). */
export function browserStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Reads a draft; any storage problem is the same as having none. */
export function readDraft(key: string, now: number, store: Store | null = browserStore()): NoteDraft | null {
  try {
    return parseDraft(store?.getItem(key), now);
  } catch {
    return null;
  }
}

/** Saves a draft; returns false when the storage refused (full or blocked), which the editor ignores: drafts are a convenience. */
export function writeDraft(key: string, fields: DraftFields, now: number, store: Store | null = browserStore()): boolean {
  try {
    if (!store) return false;
    store.setItem(key, serializeDraft(fields, now));
    return true;
  } catch {
    return false;
  }
}

export function removeDraft(key: string, store: Store | null = browserStore()): void {
  try {
    store?.removeItem(key);
  } catch {
    /* nothing to clean up */
  }
}
