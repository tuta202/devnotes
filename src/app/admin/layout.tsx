import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { todayLocal } from "@/lib/review";
import { countDueReviews } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

// The title comes from the site (“Edit post · DevNotes”); everything under /admin is for people who are signed in, so it is kept out of search.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const [dueCount, { data: isOwner }] = await Promise.all([countDueReviews(todayLocal()), supabase.rpc("is_admin")]);
  return (
    <AdminShell user={{ email: String(data.claims.email ?? "") }} dueCount={dueCount} isOwner={isOwner === true}>
      {children}
    </AdminShell>
  );
}
