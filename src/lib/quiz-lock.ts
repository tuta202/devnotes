/**
 * Notes whose questions are being written right now by THIS server instance. A second click (or a second tab) while the first is
 * still waiting for the model would pay for the same questions twice, so it is told to wait; and the panel, when it is opened
 * again while the first is still running, shows "writing" instead of an offer to start again.
 *
 * It is a guard per instance, not a lock across them, which is enough here: there is one administrator, and the questions are
 * replaced all at once anyway. It lives on `globalThis` so the routes that write and the routes that report share one set even when
 * the bundler gives each route its own copy of this module.
 */
const g = globalThis as unknown as { __quizWriting?: Set<string> };
const writing = (g.__quizWriting ??= new Set<string>());

export const isWriting = (noteId: string) => writing.has(noteId);

/** false when the note is already being written (the caller must not start a second run) */
export function beginWriting(noteId: string): boolean {
  if (writing.has(noteId)) return false;
  writing.add(noteId);
  return true;
}

export const endWriting = (noteId: string) => void writing.delete(noteId);
