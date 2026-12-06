"use server";

import { redirect } from "next/navigation";
import { adminCall, logAdmin } from "@/lib/admin-guard";
import { emailError, normalizeEmail, passwordError } from "@/lib/auth-validation";

export type CreateUserState = { error?: string; email?: string };

/**
 * Create an account (email + password) for somebody the owner invites. Anyone who is not the owner is refused before the service-role
 * client is even created. The account is confirmed at once (the owner typed the e-mail, there is no inbox to check) and marked so the
 * person must choose their own password the first time they sign in.
 */
export async function createUser(_prev: CreateUserState, formData: FormData): Promise<CreateUserState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");

  const call = await adminCall();
  if (!call.ok) return { error: call.error, email };

  const invalid = emailError(email) ?? passwordError(password, "signup");
  if (invalid) return { error: invalid, email };

  const { data, error } = await call.admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { must_change_password: true }, // app_metadata can only be written with the service key, never by the user
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.code === "user_already_exists") return { error: "An account with this email already exists.", email };
    if (error?.code === "weak_password") return { error: "That password is too weak. Use at least 8 characters.", email };
    return { error: "Could not create the account. Please try again.", email };
  }
  await logAdmin(call.supabase, "user_created", { id: data.user.id, email });
  redirect(`/admin/users/${data.user.id}?created=1`);
}
