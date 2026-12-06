import "server-only";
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
