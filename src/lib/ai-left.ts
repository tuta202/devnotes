"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The AI uses left today, as this browser last heard it. The page is rendered with the number the server read when it loaded; every AI answer
 * carries the number that is true after it, and says so here, so each place that shows the count changes at once, with no reload.
 * `null` is "no limit" (the owner of the site): nothing is shown for it.
 */
type Listener = (left: number) => void;
const listeners = new Set<Listener>();
/** The last count heard, so a panel opened later (the quiz dialog) starts from it and not from the number the page was loaded with. */
let heard: number | null = null;

/** Tell every place that shows the count. Anything that is not a whole number (the owner's null, a failed read) changes nothing. */
export function reportAiLeft(left: unknown): void {
  if (typeof left !== "number" || !Number.isFinite(left)) return;
  const n = Math.max(0, Math.floor(left));
  heard = n;
  for (const l of listeners) l(n);
}

/** Hear every report (the hook below does; so does a test). Returns the way to stop. */
export function subscribeAiLeft(l: Listener): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** `initial` comes from the server; a newer page render (router.refresh) replaces what was heard before. */
export function useAiLeft(initial: number | null): number | null {
  const [left, setLeft] = useState<number | null>(initial === null ? null : (heard ?? initial));
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setLeft(initial);
  }
  // A newer page render is fresher than anything heard before it (not on the first run: a panel opened later starts from what was heard).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else heard = null;
  }, [initial]);
  useEffect(() => {
    if (initial === null) return;
    return subscribeAiLeft(setLeft);
  }, [initial]);
  return left;
}
