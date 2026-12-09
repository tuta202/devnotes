"use client";

import { useEffect, useRef, useState } from "react";
import { draftKey, isWorthKeeping, readDraft, removeDraft, writeDraft, type DraftFields, type NoteDraft } from "@/lib/note-draft";

const DRAFT_DELAY_MS = 600;

/** Unsaved text is kept in this browser and offered back after a crash or a closed tab (never applied on its own). */
export function useNoteDraft({ noteId, initial, fields, dirty }: { noteId?: string; initial: DraftFields; fields: DraftFields; dirty: boolean }) {
  const storageKey = draftKey(noteId);
  const [offer, setOffer] = useState<NoteDraft | null>(null);
  // false until the stored draft has been looked at, and while an offer waits for an answer: nothing is written or removed then.
  const ready = useRef(false);
  const checked = useRef<string | null>(null);

  // Browser storage does not exist on the server, so it is read after the first paint (in a timer: the answer comes from outside React).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (checked.current === storageKey) return; // once per post: a refresh after saving must not offer our own draft back
      checked.current = storageKey;
      const draft = readDraft(storageKey, Date.now());
      if (draft && isWorthKeeping(draft.fields, initial)) {
        setOffer(draft);
        return;
      }
      removeDraft(storageKey);
      ready.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey, initial]);

  const { title, slug, tags, content, series, order } = fields;
  useEffect(() => {
    if (!ready.current) return;
    const timer = window.setTimeout(() => {
      if (!ready.current) return;
      if (dirty) writeDraft(storageKey, { title, slug, tags, content, series, order }, Date.now());
      else removeDraft(storageKey);
    }, DRAFT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [dirty, storageKey, title, slug, tags, content, series, order]);

  /** Hands the draft to the caller and stops offering it. */
  const take = (): DraftFields | null => {
    if (!offer) return null;
    ready.current = true;
    setOffer(null);
    return offer.fields;
  };
  const discard = () => {
    removeDraft(storageKey);
    ready.current = true;
    setOffer(null);
  };
  /** What the draft held is now in the database. */
  const clear = () => removeDraft(storageKey);

  return { offer, take, discard, clear };
}
