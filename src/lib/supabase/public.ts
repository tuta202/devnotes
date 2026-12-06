import { createClient } from "@supabase/supabase-js";

/**
 * A client for pages everyone can see: it never reads cookies, so the pages that use it can be rendered once and cached.
 * It only has the anon role: the one thing it can ask for is a note shared by link (get_public_note).
 */
export function createPublicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
