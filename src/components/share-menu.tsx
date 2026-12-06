"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { IconCheck, IconChevronDown, IconCopy, IconExternal } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { shareUrl } from "@/lib/share-token";

const noSubscription = () => () => {};
const useOrigin = () => useSyncExternalStore(noSubscription, () => window.location.origin, () => "");

const itemClass = "flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-meta font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg";

/**
 * "Link" menu of a shared note being read: copy its share link (so it can be sent without going to the editor) or open the shared page.
 * One button instead of two keeps the row under the title short on a narrow screen.
 */
export function ShareMenu({ token }: { token: string }) {
  const { toast } = useToast();
  const origin = useOrigin();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function copy() {
    setOpen(false);
    try {
      await navigator.clipboard.writeText(shareUrl(origin, token));
      setCopied(true);
      toast("Link copied.", "success");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast("Could not copy. Open the shared page and copy its address.", "danger");
    }
  }

  return (
    <div ref={root} className="relative">
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        {copied ? <IconCheck className="size-4" /> : <IconCopy className="size-4" />} Link <IconChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <div role="menu" aria-label="Shared link" className="absolute left-0 top-full z-50 mt-2 w-48 rounded-xl border border-border bg-surface p-1 shadow-lg">
          <button type="button" role="menuitem" onClick={() => void copy()} disabled={!origin} className={itemClass}>
            <IconCopy className="size-4" /> Copy link
          </button>
          <Link role="menuitem" href={`/p/${token}`} target="_blank" onClick={() => setOpen(false)} className={itemClass}>
            <IconExternal className="size-4" /> Open shared page
          </Link>
        </div>
      )}
    </div>
  );
}
