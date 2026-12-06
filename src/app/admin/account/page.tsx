import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ReviewEmailForm } from "@/components/account-preferences";
import { ChangePasswordForm } from "@/components/change-password-form";
import { reviewEmailForPeople } from "@/lib/review-email";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = String(data?.claims?.email ?? "");
  // Set when the owner creates the account or resets its password: the person must pick their own before anything else.
  const required = data?.claims?.app_metadata?.must_change_password === true;
  const { data: account } = required ? { data: null } : await supabase.rpc("my_account");
  const a = account as { review_email: boolean; owner: boolean; ai_limit: number | null; ai_used: number } | null;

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
      {a && (
        <>
          <Card className="space-y-5 p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-card font-semibold">Reminders</h2>
              <p className="text-meta text-fg-muted">Notes you put in the review schedule come back after 1, 3, 7, 14, 30, 60 and then every 120 days.</p>
            </div>
            {a.owner || reviewEmailForPeople() ? (
              <ReviewEmailForm initial={a.review_email} />
            ) : (
              <p className="text-meta text-fg-muted">They are waiting for you in the Review list. There is no reminder e-mail for your account.</p>
            )}
          </Card>
          <Card className="space-y-2 p-5 sm:p-6">
            <h2 className="text-card font-semibold">AI</h2>
            <p className="text-meta text-fg-muted">
              {a.ai_limit === null
                ? "You are the owner of the site: AI has no daily limit for you (it uses your key)."
                : a.ai_limit === 0
                  ? "AI is not turned on for your account. Ask the owner of the site if you would like to use it."
                  : `You have ${Math.max(0, a.ai_limit - a.ai_used)} of ${a.ai_limit} AI uses left today. They reset at midnight (Vietnam time).`}
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
