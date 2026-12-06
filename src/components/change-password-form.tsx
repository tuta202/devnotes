"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { IconEye, IconEyeOff } from "@/components/ui/icons";
import { Field, Input } from "@/components/ui/input";
import { MIN_PASSWORD } from "@/lib/auth-validation";
import { changePassword, type ChangePasswordState } from "@/app/admin/(shell)/account/actions";

/** Change your own password: current one first, then the new one twice. `required` = an admin set a temporary password. */
export function ChangePasswordForm({ required }: { required: boolean }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<ChangePasswordState, FormData>(changePassword, {});
  const [show, setShow] = useState(false);

  // After a change the session token still says "must change password": get a fresh one, then carry on.
  useEffect(() => {
    if (!state.done) return;
    let cancelled = false;
    (async () => {
      await createClient().auth.refreshSession();
      if (cancelled) return;
      router.refresh();
      if (required) router.replace("/admin");
    })();
    return () => {
      cancelled = true;
    };
  }, [state.done, required, router]);

  const type = show ? "text" : "password";
  return (
    <form action={formAction} className="space-y-5" key={state.done ? "done" : "form"}>
      <Field label="Current password">
        <Input name="current" type={type} required autoComplete="current-password" maxLength={128} />
      </Field>

      <Field label="New password" hint={`At least ${MIN_PASSWORD} characters.`}>
        <div className="relative">
          <Input name="next" type={type} required minLength={MIN_PASSWORD} autoComplete="new-password" maxLength={72} className="pr-11" />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide passwords" : "Show passwords"}
            aria-pressed={show}
            className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            {show ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
          </button>
        </div>
      </Field>

      <Field label="Confirm new password">
        <Input name="confirm" type={type} required autoComplete="new-password" maxLength={72} />
      </Field>

      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {state.error}
        </p>
      )}
      {state.done && (
        <p role="status" className="rounded-lg bg-success-subtle px-3 py-2 text-meta text-success-fg">
          Password changed. Use the new one next time you sign in.
        </p>
      )}

      <Button disabled={pending}>{pending ? "Saving…" : "Change password"}</Button>
    </form>
  );
}
