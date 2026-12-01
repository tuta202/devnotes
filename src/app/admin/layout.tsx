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
  const { data: isAdmin } = await supabase.rpc("is_admin");

  if (isAdmin !== true) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Access denied</h1>
        <p className="text-meta text-fg-muted">This account is not an administrator of this blog.</p>
        <form action="/auth/signout" method="post">
          <button className="h-10 rounded-lg bg-brand px-4 font-medium text-on-brand hover:bg-brand-hover">Sign out</button>
        </form>
      </main>
    );
  }
  const dueCount = await countDueReviews(todayLocal());
  return (
    <AdminShell user={{ email: String(data.claims.email ?? "") }} dueCount={dueCount}>
      {children}
    </AdminShell>
  );
}
