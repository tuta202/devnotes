import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { todayLocal } from "@/lib/review";
import { countDueReviews } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const dueCount = await countDueReviews(todayLocal());
  return (
    <AdminShell user={{ email: String(data.claims.email ?? "") }} dueCount={dueCount}>
      {children}
    </AdminShell>
  );
}
