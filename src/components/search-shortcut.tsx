"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Is the focus in something you type into? Then "/" must stay a letter. */
function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/**
 * "/" or Ctrl/⌘+K jumps to search: it focuses the search box in the header, or opens the search page when the box is hidden
 * (phones). Escape inside the box leaves it again.
 */
export function SearchShortcut({ inputId }: { inputId: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const input = document.getElementById(inputId) as HTMLInputElement | null;
      if (e.key === "Escape" && e.target === input) return input?.blur();
      const slash = e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e.target);
      const k = e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !e.altKey;
      if (!slash && !k) return;
      e.preventDefault();
      if (input && input.offsetParent !== null) {
        input.focus();
        input.select();
      } else router.push("/search");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [inputId, router]);
  return null;
}
