import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ChangePasswordForm } from "@/components/change-password-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = String(data?.claims?.email ?? "");
  // Set when the owner creates the account or resets its password: the person must pick their own before anything else.
  const required = data?.claims?.app_metadata?.must_change_password === true;

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Account" description={email} />
      {required && (
        <p role="status" className="rounded-xl bg-warning-subtle px-4 py-3 text-meta text-warning-fg">
          You were given a temporary password. Choose your own to continue.
        </p>
      )}
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="text-card font-semibold">Change password</h2>
          <p className="text-meta text-fg-muted">Enter your current password, then choose a new one.</p>
        </div>
        <ChangePasswordForm required={required} />
      </Card>
    </div>
  );
}
