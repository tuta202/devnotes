"use client";

import { actionButtonClass } from "@/components/article-actions";
import { IconBookmark } from "@/components/ui/icons";
import { isSaved } from "@/lib/saved";
import { toggleSavedNote, useSavedList } from "@/lib/use-saved";

/** Bookmark toggle for the reading list ("Saved" page). Kept on this device. */
export function SaveButton({ slug, title, className }: { slug: string; title: string; className?: string }) {
  const saved = isSaved(useSavedList(), slug);
  const label = saved ? "Remove from saved" : "Save for later";
  return (
    <button
      type="button"
      onClick={() => toggleSavedNote({ slug, title })}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={actionButtonClass(saved, className)}
    >
      <IconBookmark filled={saved} className="size-4" />
    </button>
  );
}
