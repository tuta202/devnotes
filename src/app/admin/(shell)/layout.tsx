import { AdminShell } from "@/components/admin-shell";
import { todayLocal } from "@/lib/review";
import { countDueReviews } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

/** The notebook frame: side rail, search, account. (The signed-in check is in the layout above.) */
export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const [dueCount, { data: isOwner }] = await Promise.all([countDueReviews(todayLocal()), supabase.rpc("is_admin")]);
  return (
    <AdminShell user={{ email: String(data?.claims?.email ?? "") }} dueCount={dueCount} isOwner={isOwner === true}>
      {children}
    </AdminShell>
  );
}
