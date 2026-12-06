"use server";

import { redirect } from "next/navigation";
import { adminCall, loadManageableUser, logAdmin, requireAdmin } from "@/lib/admin-guard";
import { emailError, normalizeEmail, passwordError } from "@/lib/auth-validation";
import { removeUserImages } from "@/lib/user-images";

export type AccountActionState = { error?: string; done?: boolean };

/**
 * Set a new password for somebody (they forgot theirs, or the first one was typed wrong). Only the owner gets past `adminCall`; the target
 * must not be the owner. The person is signed out everywhere and must choose their own password at the next sign-in.
 */
export async function resetPassword(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  const call = await adminCall();
  if (!call.ok) return { error: call.error };
  const found = await loadManageableUser(call.supabase, String(formData.get("userId") ?? ""));
  if ("error" in found) return { error: found.error };
  const { user } = found;

  const password = String(formData.get("password") ?? "");
  const invalid = passwordError(password, "signup");
  if (invalid) return { error: invalid };

  const { error } = await call.admin.auth.admin.updateUserById(user.id, { password, app_metadata: { must_change_password: true } });
  if (error) {
    if (error.code === "same_password") return { error: "That is already this account's password." };
    if (error.code === "weak_password") return { error: "That password is too weak. Use at least 8 characters." };
    return { error: "Could not change the password. Please try again." };
  }
  await call.supabase.rpc("admin_revoke_sessions", { p_user_id: user.id });
  await logAdmin(call.supabase, "password_reset", { id: user.id, email: user.email });
  return { done: true };
}

/** Fix a wrongly typed e-mail. The account keeps its notes; the person is signed out everywhere. */
export async function changeEmail(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  const call = await adminCall();
  if (!call.ok) return { error: call.error };
  const found = await loadManageableUser(call.supabase, String(formData.get("userId") ?? ""));
  if ("error" in found) return { error: found.error };
  const { user } = found;

  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const invalid = emailError(email);
  if (invalid) return { error: invalid };
  if (email === user.email.toLowerCase()) return { error: "That is already this account's email." };

  const { error } = await call.admin.auth.admin.updateUserById(user.id, { email, email_confirm: true });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists" || /already (been )?registered|already exists/i.test(error.message)) {
      return { error: "Another account already uses this email." };
    }
    return { error: "Could not change the email. Please try again." };
  }
  await call.supabase.rpc("admin_revoke_sessions", { p_user_id: user.id });
  await logAdmin(call.supabase, "email_changed", { id: user.id, email }, { from: user.email, to: email });
  redirect(`/admin/users/${user.id}?emailChanged=1`);
}

/**
 * Delete an account for good. The owner must type the account's e-mail (checked here, not only in the browser). The person's notes, history,
 * review schedule and quiz go with the account (ON DELETE CASCADE); their images are removed from storage first. The log keeps only the e-mail.
 */
export async function deleteUser(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  const call = await adminCall();
  if (!call.ok) return { error: call.error };
  const found = await loadManageableUser(call.supabase, String(formData.get("userId") ?? ""));
  if ("error" in found) return { error: found.error };
  const { user } = found;
  if (user.id === call.actorId) return { error: "You cannot delete your own account." };

  if (normalizeEmail(String(formData.get("confirmEmail") ?? "")) !== user.email.toLowerCase()) {
    return { error: "The email you typed does not match this account." };
  }

  await call.supabase.rpc("admin_revoke_sessions", { p_user_id: user.id }); // first: no device keeps working while the rest is done
  const images = await removeUserImages(call.admin, user.id);
  const { error } = await call.admin.auth.admin.deleteUser(user.id);
  if (error) return { error: "Could not delete the account. Please try again." };
  await logAdmin(call.supabase, "user_deleted", { id: user.id, email: user.email }, { images_removed: images.removed, images_failed: images.failed });
  redirect("/admin/users?deleted=1");
}

/**
 * How many AI uses per day this person has (0 = AI is off for them). Set with the owner's own session: the database function checks the
 * caller is the owner and the target is not, so no service key is involved. The owner of the site is not limited.
 */
export async function setAiLimit(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  const call = await requireAdmin();
  if (!call.ok) return { error: call.error };
  const found = await loadManageableUser(call.supabase, String(formData.get("userId") ?? ""));
  if ("error" in found) return { error: found.error };
  const raw = String(formData.get("limit") ?? "").trim();
  const limit = Number(raw);
  if (raw === "" || !Number.isInteger(limit) || limit < 0 || limit > 500) return { error: "Enter a whole number from 0 to 500." };

  const { error } = await call.supabase.rpc("admin_set_ai_limit", { p_user_id: found.user.id, p_limit: limit });
  if (error) return { error: "Could not save the limit. Please try again." };
  await logAdmin(call.supabase, "ai_limit_changed", { id: found.user.id, email: found.user.email }, { per_day: limit });
  return { done: true };
}
