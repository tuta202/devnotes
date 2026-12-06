import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * A client with the service-role key: it bypasses every security rule. Server only (the `server-only` import fails the
 * build if a client component ever imports this file), and only for actions that first check the caller is an admin.
 * Returns null when the key is not configured, so features that need it can say so instead of crashing.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
