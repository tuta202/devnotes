"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { renewShareLink, shareNote, stopSharing } from "@/app/admin/actions";
import { Button, buttonClass } from "@/components/ui/button";
import { IconCheck, IconCopy, IconExternal } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { shareUrl } from "@/lib/share-token";

const noSubscription = () => () => {};
/** The address of this site as the browser sees it ("" while the page is rendered on the server). */
const useOrigin = () => useSyncExternalStore(noSubscription, () => window.location.origin, () => "");

/**
 * Sharing a post by link. Like the reminder switch it acts at once, not with Save: the link is made (or taken away) by the database, so
 * what is on this page is what the database holds. The secret in the link is not a title or a slug: nobody can guess it, and a new one
 * can be made whenever the old one should stop working.
 */
export function SharePanel({ noteId, token, onToken }: { noteId?: string; token: string | null; onToken: (token: string | null) => void }) {
  const { toast } = useToast();
  const origin = useOrigin();
  const [pending, start] = useTransition();
  const [ask, setAsk] = useState<"stop" | "renew" | null>(null);
  const [copied, setCopied] = useState(false);
  const link = token && origin ? shareUrl(origin, token) : token ? `/p/${token}` : "";

  function run(action: (id: string) => Promise<{ ok: true; token: string | null } | { ok: false; error: string }>, done: string) {
    if (!noteId) return;
    setAsk(null);
    start(async () => {
      const res = await action(noteId);
      if (!res.ok) {
        toast(res.error, "danger");
        return;
      }
      onToken(res.token);
      setCopied(false);
      toast(done, "success");
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast("Could not copy. Select the link and copy it by hand.", "danger");
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-body font-medium text-fg">Share by link</p>
        <p className="text-meta text-fg-muted">
          {!noteId ? "Save the post first, then you can share it." : token ? "Anyone who has this link can read the post, without signing in. It is not listed anywhere." : "Only you can read this post."}
        </p>
        {noteId && !token && (
          <Button type="button" size="sm" variant="secondary" className="ml-auto" disabled={pending} onClick={() => run(shareNote, "Link created.")}>
            {pending ? "Creating…" : "Create share link"}
          </Button>
        )}
      </div>

      {noteId && token && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Input readOnly value={link} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} spellCheck={false} className="min-w-0 flex-1 font-mono text-meta" />
            <Button type="button" size="sm" variant="secondary" onClick={() => void copy()}>
              {copied ? <IconCheck className="size-4" /> : <IconCopy className="size-4" />} {copied ? "Copied" : "Copy link"}
            </Button>
            <Link href={`/p/${token}`} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "ghost", size: "sm" })}>
              <IconExternal className="size-4" /> Open
            </Link>
          </div>

          {ask === null ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setAsk("renew")}>
                Make a new link
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setAsk("stop")} className="text-danger-fg">
                Stop sharing
              </Button>
            </div>
          ) : (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
              <p className="min-w-0 flex-1">
                {ask === "stop" ? "The link stops working at once. Sharing again later makes a different link." : "The current link stops working at once, and you get a new one to send."}
              </p>
              <Button type="button" size="sm" disabled={pending} onClick={() => (ask === "stop" ? run(stopSharing, "Sharing stopped.") : run(renewShareLink, "New link made. The old one no longer works."))}>
                {ask === "stop" ? "Stop sharing" : "Make a new link"}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setAsk(null)}>
                Cancel
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
