"use client";

import { useOptimistic, useTransition } from "react";
import { setBookmark } from "@/app/admin/bookmark-actions";
import { buttonClass } from "@/components/ui/button";
import { IconBookmark } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

/**
 * Bookmark toggle of one post. The mark flips at once and the save runs in the background: when it fails the mark goes back by itself
 * (the optimistic value only lives while the action runs, then the value the page was rendered with comes back) and a message says why.
 * After a successful save the page is rendered again by the server action, so `bookmarked` arrives as the new value.
 *
 * `label` shows a word next to the icon (the reading page); without it the button is an icon only (the rows of the list).
 */
export function BookmarkButton({ noteId, title, bookmarked, label = false, className }: { noteId: string; title: string; bookmarked: boolean; label?: boolean; className?: string }) {
  const { toast } = useToast();
  const [on, setOn] = useOptimistic(bookmarked);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !on;
    startTransition(async () => {
      setOn(next);
      const res = await setBookmark(noteId, next);
      if (!res.ok) toast(res.error, "danger");
      else toast(next ? "Bookmarked." : "Bookmark removed.", "success");
    });
  }

  // The name stays the same and `aria-pressed` carries the state: a name that also changed would be read twice ("Bookmarked, pressed").
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={on}
      aria-label={label ? undefined : `Bookmark ${title}`}
      title={on ? "Remove bookmark" : "Bookmark this post"}
      className={buttonClass({ variant: label ? "secondary" : "ghost", size: "sm", className: cn(!label && "px-2", className) })}
    >
      {/* the colour is on the icon, not the button: cn() does not merge two text colours, so a second one on the button would be a coin toss */}
      <IconBookmark filled={on} className={cn("size-4", on && "text-brand")} />
      {label && <span>Bookmark</span>}
    </button>
  );
}
