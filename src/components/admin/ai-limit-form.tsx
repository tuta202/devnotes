"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { setAiLimit, type AccountActionState } from "@/app/admin/(shell)/users/[id]/actions";

/** The owner chooses how many AI uses per day this person has. 0 turns AI off for them. */
export function AiLimitForm({ userId, limit }: { userId: string; limit: number }) {
  const [state, formAction, pending] = useActionState<AccountActionState, FormData>(setAiLimit, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="userId" value={userId} />
      <Field label="AI uses per day" hint="Restructure, Suggest details, writing a quiz's questions and checking answers with AI each take one use. Starting a quiz from saved questions is free. 0 turns AI off for this person.">
        <Input name="limit" type="number" inputMode="numeric" min={0} max={500} step={1} required defaultValue={limit} className="w-32" />
      </Field>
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
