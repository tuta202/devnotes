"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { setReviewEnabled } from "@/app/admin/actions";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/text";

/** "Remind me to read this again": puts the post into the review schedule (or takes it out). It acts at once, not with Save. */
export function ReviewToggle({ noteId, initialDueOn }: { noteId?: string; initialDueOn: string | null }) {
  const { toast } = useToast();
  const [dueOn, setDueOn] = useState<string | null>(initialDueOn);
  const [pending, start] = useTransition();
  const on = dueOn !== null;

  function change(next: boolean) {
    if (!noteId) return;
    start(async () => {
      const res = await setReviewEnabled(noteId, next);
      if (!res.ok) {
        toast(res.error, "danger");
        return;
      }
      setDueOn(res.dueOn);
      toast(next ? `Reminder on. First one on ${formatDate(res.dueOn)}.` : "Reminders turned off for this post.", "success");
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border bg-surface-2 px-4 py-3">
      <label className={`flex items-center gap-2.5 text-body font-medium text-fg ${noteId ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
        <input type="checkbox" checked={on} disabled={!noteId || pending} onChange={(e) => change(e.target.checked)} className="size-4 accent-[var(--brand)]" />
        Remind me to read this again
      </label>
      <p className="text-meta text-fg-muted">
        {!noteId ? (
          "Save the post first, then you can turn this on."
        ) : on ? (
          <>
            Next reminder: <strong className="font-medium text-fg">{formatDate(dueOn)}</strong> · <Link href="/admin/review" className="underline underline-offset-2">Review list</Link>
          </>
        ) : (
          "Spaced reminders after 1, 3, 7, 14, 30, 60 and every 120 days."
        )}
      </p>
    </div>
  );
}
