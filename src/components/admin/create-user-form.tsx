"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, RequiredNote } from "@/components/ui/input";
import { PasswordField } from "@/components/admin/password-field";
import { createUser, type CreateUserState } from "@/app/admin/(shell)/users/new/actions";

/** Email + a temporary password the owner chooses (or generates) and shares with the person out of band. */
export function CreateUserForm() {
  const [state, formAction, pending] = useActionState<CreateUserState, FormData>(createUser, {});

  return (
    <form action={formAction} className="space-y-5">
      <RequiredNote />
      <Field label="Email" required>
        <Input name="email" type="email" required autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={254} placeholder="person@example.com" defaultValue={state.email ?? ""} key={state.email ?? "new"} />
      </Field>

      <PasswordField marked hint="At least 8 characters. Send it to the person yourself. They must choose their own password the first time they sign in." />

      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {state.error}
        </p>
      )}

      <Button size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Creating…" : "Create account"}
      </Button>
    </form>
  );
}
