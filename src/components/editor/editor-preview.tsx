"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { MarkdownPreview } from "@/components/markdown-preview";
import { resolveWikilinks, type NoteRef } from "@/lib/wikilinks";

/**
 * Typing pauses this long before the preview is drawn again. Drawing takes longer the longer the post, and a key pressed meanwhile waits
 * for it, so a long post waits for a longer pause.
 */
const pause = (length: number) => Math.min(1500, Math.max(300, length / 30));

// the same width as Tailwind's `lg`, from which the preview sits beside the text instead of behind its own tab
const WIDE = "(min-width: 64rem)";
function subscribe(changed: () => void) {
  const media = window.matchMedia(WIDE);
  media.addEventListener("change", changed);
  return () => media.removeEventListener("change", changed);
}

/**
 * The rendered post beside (or, on a phone, instead of) the text. Turning Markdown into elements takes long enough to make typing lag,
 * even on a short post, so it happens only when the preview is on screen, and only when typing pauses. When it comes on screen it shows
 * the text as it is at that moment.
 */
export function EditorPreview({ content, noteIndex, chosen }: { content: string; noteIndex: NoteRef[]; /** the Preview tab is the chosen one */ chosen: boolean }) {
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
  const visible = wide || chosen;

  const [settled, setSettled] = useState(content);
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) setSettled(content);
  }
  // emptied text costs nothing to draw, and keeping the old one would show deleted words when typing starts again
  if (settled && !content.trim()) setSettled("");
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setSettled(content), pause(content.length));
    return () => window.clearTimeout(timer);
  }, [content, visible]);

  const rendered = useMemo(
    () => (settled.trim() ? <MarkdownPreview>{resolveWikilinks(settled, noteIndex, { keepUnresolved: true, href: (n) => (n.id ? `/admin/${n.id}` : "") })}</MarkdownPreview> : null),
    [settled, noteIndex],
  );

  if (!visible) return null;
  return content.trim() ? rendered : <p className="text-fg-subtle">The preview will appear here.</p>;
}
