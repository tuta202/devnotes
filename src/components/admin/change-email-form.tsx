"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { changeEmail, type AccountActionState } from "@/app/admin/(shell)/users/[id]/actions";

/** Fix a mistyped email without losing the account's data. */
export function ChangeEmailForm({ userId, email }: { userId: string; email: string }) {
  const [state, formAction, pending] = useActionState<AccountActionState, FormData>(changeEmail, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="userId" value={userId} />
      <Field label="Email" hint="Changing it signs the person out everywhere. Their notes stay.">
        <Input name="email" type="email" required autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={254} defaultValue={email} />
      </Field>
      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {state.error}
        </p>
      )}
      <Button disabled={pending}>{pending ? "Saving…" : "Change email"}</Button>
    </form>
  );
}
