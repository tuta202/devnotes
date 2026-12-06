"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { deleteUser, type AccountActionState } from "@/app/admin/(shell)/users/[id]/actions";

/** Permanent deletion, guarded by typing the account's email. The server checks it again. */
export function DeleteUserForm({ userId, email }: { userId: string; email: string }) {
  const [state, formAction, pending] = useActionState<AccountActionState, FormData>(deleteUser, {});
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="userId" value={userId} />
      <Field label={`Type ${email} to confirm`}>
        <Input name="confirmEmail" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
      </Field>
      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {state.error}
        </p>
      )}
      <Button variant="danger" disabled={pending || !matches}>
        {pending ? "Deleting…" : "Delete account permanently"}
      </Button>
    </form>
  );
}
