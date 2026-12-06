"use server";

import { createClient as createSupabase } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authErrorMessage, confirmError, newPasswordError, passwordError } from "@/lib/auth-validation";

export type ChangePasswordState = { error?: string; done?: boolean };

/**
 * Change your own password. The current password is checked first, on the server, with a throw-away client so the real
 * session is untouched (a session left open on a shared computer cannot silently change it). The "must change it" mark
 * is cleared only after the new password was saved, so it cannot be cleared without a password actually being set.
 */
export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const problem = passwordError(current, "signin") ?? newPasswordError(current, next) ?? confirmError(next, confirm);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  const email = data?.claims?.email;
  if (!uid || !email) return { error: "Please sign in again." };

  const probe = createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const check = await probe.auth.signInWithPassword({ email, password: current });
  if (check.error) return { error: check.error.code === "invalid_credentials" ? "Your current password is not correct." : authErrorMessage(check.error) };
  await probe.auth.signOut({ scope: "local" }); // end only the probe's own session: the default scope would sign the person out everywhere

  // 1) the password, with the person's own session (a self-service change keeps that session alive)...
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: authErrorMessage(error) };

  // 2) ...and only then the "must change it" mark (app_metadata can be written with the service key only). The admin API
  // is not used for the password itself: it ends every session of the account, including the one in use.
  const admin = createAdminClient();
  if (admin) {
    const cleared = await admin.auth.admin.updateUserById(uid, { app_metadata: { must_change_password: false } });
    if (cleared.error) return { error: "Your password was changed, but we could not finish. Please change it once more." };
  }
  return { done: true };
}

export type PreferenceState = { error?: string; done?: boolean };

/** Whether the person wants the daily e-mail of notes to read again. Their own setting, by their own session. */
export async function saveReviewEmail(_prev: PreferenceState, formData: FormData): Promise<PreferenceState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return { error: "Please sign in again." };
  const { error } = await supabase.rpc("set_my_review_email", { p_on: formData.get("on") === "on" });
  if (error) return { error: "Could not save. Please try again." };
  return { done: true };
}
