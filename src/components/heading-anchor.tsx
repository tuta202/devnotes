"use client";

import { useState } from "react";
import { IconCheck } from "@/components/ui/icons";

/** The "#" that appears next to a heading: it jumps to the section and copies the link to it. */
export function HeadingAnchor({ id }: { id: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${id}`);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      /* clipboard not available: the address bar still has the link */
    }
  }
  return (
    <a
      href={`#${id}`}
      data-hl-skip
      onClick={copy}
      aria-label={done ? "Link copied" : "Copy link to this section"}
      title={done ? "Link copied" : "Copy link to this section"}
      className="ml-2 inline-block select-none font-normal text-fg-subtle no-underline opacity-0 transition-opacity hover:text-fg focus-visible:opacity-100 group-hover/heading:opacity-100"
    >
      {done ? <IconCheck className="inline size-[0.8em] align-baseline" /> : "#"}
    </a>
  );
}
