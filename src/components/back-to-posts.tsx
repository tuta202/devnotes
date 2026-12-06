"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { IconArrowLeft } from "@/components/ui/icons";

type NavigationLike = { currentEntry?: { index: number } | null; entries?: () => { url?: string | null }[] };

/** True when the page before this one, in this tab, is the list of posts (any filter, search or page of it). */
function cameFromList(): boolean {
  try {
    const nav = (window as unknown as { navigation?: NavigationLike }).navigation;
    const at = nav?.currentEntry?.index;
    const prev = typeof at === "number" && at > 0 ? nav?.entries?.()[at - 1]?.url : null;
    if (!prev) return false;
    const url = new URL(prev);
    return url.origin === window.location.origin && url.pathname === "/admin";
  } catch {
    return false;
  }
}

/**
 * "Posts" on the reading page. When you came from the list it goes back to that exact list (the tag, the search and the page you had,
 * and where you had scrolled to); otherwise (a new tab, a bookmark, from the editor) it opens the list. A browser without the
 * Navigation API always opens the list.
 */
export function BackToPosts() {
  const router = useRouter();
  return (
    <Link
      href="/admin"
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (cameFromList()) {
          e.preventDefault();
          router.back();
        }
      }}
      className={buttonClass({ variant: "secondary", size: "sm" })}
    >
      <IconArrowLeft className="size-4" /> Posts
    </Link>
  );
}
