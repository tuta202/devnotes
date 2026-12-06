"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { IconCheck, IconCopy } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { shareUrl } from "@/lib/share-token";

const noSubscription = () => () => {};
const useOrigin = () => useSyncExternalStore(noSubscription, () => window.location.origin, () => "");

/** Copies the share link of the note being read, so it can be sent without going to the editor. */
export function CopyShareLink({ token }: { token: string }) {
  const { toast } = useToast();
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl(origin, token));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast("Could not copy. Open the shared page and copy its address.", "danger");
    }
  }
  return (
    <Button type="button" variant="ghost" size="sm" onClick={() => void copy()} disabled={!origin}>
      {copied ? <IconCheck className="size-4" /> : <IconCopy className="size-4" />} {copied ? "Copied" : "Copy link"}
    </Button>
  );
}
