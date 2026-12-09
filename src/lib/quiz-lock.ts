/** Per server instance, not a lock across instances: enough with one administrator. On `globalThis` so every route shares one set even when the bundler gives each its own copy of this module. */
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
