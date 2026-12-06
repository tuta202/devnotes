"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/admin/password-field";
import { resetPassword, type AccountActionState } from "@/app/admin/(shell)/users/[id]/actions";

/** The owner sets a new password for one user (for example when they forgot it). */
export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, formAction, pending] = useActionState<AccountActionState, FormData>(resetPassword, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="userId" value={userId} />
      <PasswordField label="New password" hint="At least 8 characters. Send it to the person yourself. They are signed out everywhere and must choose their own password at the next sign-in." />

      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {state.error}
        </p>
      )}
      {state.done && (
        <p role="status" className="rounded-lg bg-success-subtle px-3 py-2 text-meta text-success-fg">
          Password changed. Send the new password to the person.
        </p>
      )}

      <Button disabled={pending}>{pending ? "Saving…" : "Set new password"}</Button>
    </form>
  );
}
