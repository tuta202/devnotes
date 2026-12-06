"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { saveReviewEmail, type PreferenceState } from "@/app/admin/(shell)/account/actions";

/** "E-mail me when notes are due": the person's own switch for the daily reminder. */
export function ReviewEmailForm({ initial }: { initial: boolean }) {
  const [state, formAction, pending] = useActionState<PreferenceState, FormData>(saveReviewEmail, {});
  return (
    <form action={formAction} className="space-y-4">
      <label className="flex cursor-pointer items-start gap-3 text-body">
        <input type="checkbox" name="on" defaultChecked={initial} className="mt-1 size-4 accent-[var(--brand)]" />
        <span>
          E-mail me each morning when notes are due to read again
          <span className="block text-meta text-fg-muted">Sent to the e-mail of this account, and lists only your own notes. You can turn it off here at any time.</span>
        </span>
      </label>
      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {state.error}
        </p>
      )}
      {state.done && (
        <p role="status" className="rounded-lg bg-success-subtle px-3 py-2 text-meta text-success-fg">
          Saved.
        </p>
      )}
      <Button disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}
