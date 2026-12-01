import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Proves the caller is the admin with *their own* session (the database answers is_admin()). */
export async function requireAdmin() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { ok: false as const, error: "Bạn cần đăng nhập." };
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) return { ok: false as const, error: "Chỉ quản trị viên mới làm được việc này." };
  return { ok: true as const, supabase };
}
