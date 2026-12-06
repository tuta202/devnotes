import "server-only";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** The signed-in person's id, from their own session (the token is checked locally, no network call). Null when nobody is signed in. */
export async function currentUserId(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string | null> {
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  return typeof sub === "string" && sub !== "" ? sub : null;
}

/**
 * Proves the caller is signed in, with their *own* session, and gives back that session's client and the person's id. Everything a person
 * can read or change is then decided by the database (row level security: a note belongs to its owner), never by this function alone.
 */
export async function requireUser() {
  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { ok: false as const, error: "Please sign in first." };
  return { ok: true as const, supabase, userId };
}

/** Proves the caller is the owner of the site (a row in `admins`): the database answers is_admin() for the caller's own session. */
export async function requireAdmin() {
  const guard = await requireUser();
  if (!guard.ok) return guard;
  const { data: isAdmin } = await guard.supabase.rpc("is_admin");
  if (isAdmin !== true) return { ok: false as const, error: "Only an administrator can do this." };
  return guard;
}

/* ───────────── managing people (owner of the site only) ───────────── */

export type TargetUser = { id: string; email: string; created_at: string; last_sign_in_at: string | null; is_admin: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

/**
 * Everything a server action that changes accounts needs, after proving the caller is the owner of the site with *their own* session
 * (the database answers `is_admin()`). Only then is the service-role client created, so a request from anybody else never reaches code
 * that can bypass the security rules.
 */
export async function adminCall() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;
  const admin = createAdminClient();
  if (!admin) return { ok: false as const, error: "This server is missing the service key, so accounts cannot be managed from here." };
  return { ok: true as const, supabase: guard.supabase, admin, actorId: guard.userId };
}

/**
 * The account an action is about. The owner of the site is refused: owners are managed in the database by hand, which keeps the web from
 * being a way to lock out or delete the owner.
 */
export async function loadManageableUser(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<{ user: TargetUser } | { error: string }> {
  if (!isUuid(id)) return { error: "That account was not found." };
  const { data, error } = await supabase.rpc("admin_get_user", { p_user_id: id });
  if (error || !data) return { error: "That account was not found." };
  const user = data as TargetUser;
  if (user.is_admin) return { error: "The owner's account cannot be changed here." };
  return { user };
}

/** Write one line to the activity log. A logging failure never undoes the change that was just made. */
export async function logAdmin(
  supabase: Awaited<ReturnType<typeof createClient>>,
  action: "user_created" | "password_reset" | "email_changed" | "user_deleted" | "ai_limit_changed",
  target: { id: string | null; email: string },
  details: Record<string, unknown> = {},
) {
  await supabase.rpc("admin_log", { p_action: action, p_target_id: target.id, p_target_email: target.email, p_details: details });
}

/** For the pages of the people area: anybody who is not the owner of the site goes back to their own notes. (The actions check again.) */
export async function requireOwnerPage() {
  const guard = await requireAdmin();
  if (!guard.ok) redirect("/admin");
  return guard;
}
