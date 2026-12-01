"use client";

import { useState } from "react";
import { IconCheck, IconCopy } from "@/components/ui/icons";

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      /* clipboard not available (insecure origin): nothing to do */
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={done ? "Đã chép" : "Chép code"}
      className="absolute right-2 top-2 flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 text-label font-medium text-fg-muted opacity-0 shadow-sm transition-opacity hover:text-fg focus-visible:opacity-100 group-hover:opacity-100"
    >
      {done ? <IconCheck className="size-4" /> : <IconCopy className="size-4" />}
      {done ? "Đã chép" : "Chép"}
    </button>
  );
}
