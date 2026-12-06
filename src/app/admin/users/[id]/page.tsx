import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChangeEmailForm } from "@/components/admin/change-email-form";
import { DeleteUserForm } from "@/components/admin/delete-user-form";
import { ResetPasswordForm } from "@/components/admin/reset-password-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { isUuid, requireOwnerPage, type TargetUser } from "@/lib/admin-guard";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Person" };

export default async function ManageUserPage({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  const { supabase } = await requireOwnerPage();
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();

  const { data, error } = await supabase.rpc("admin_get_user", { p_user_id: id });
  if (error || !data) notFound();
  const u = data as TargetUser;

  return (
    <div className="space-y-6">
      <PageHeader title={u.email} description={`Joined ${formatDate(u.created_at)}. ${u.last_sign_in_at ? `Last signed in ${formatDate(u.last_sign_in_at)}.` : "Has not signed in yet."}`} />

      {sp.created !== undefined && (
        <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">
          Account created. Send the person their email and the temporary password yourself. They choose their own password when they first sign in.
        </p>
      )}
      {sp.emailChanged !== undefined && (
        <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">
          Email changed. The person was signed out everywhere and signs in with the new email.
        </p>
      )}

      {u.is_admin ? (
        <Card className="p-6 text-meta text-fg-muted">This account is the owner of the site. It is managed in the database, not here.</Card>
      ) : (
        <>
          <Card className="max-w-xl space-y-4 p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-card font-semibold">Email</h2>
              <p className="text-meta text-fg-muted">Typed it wrong? Change it here instead of deleting the account.</p>
            </div>
            <ChangeEmailForm userId={u.id} email={u.email} />
          </Card>
          <Card className="max-w-xl space-y-4 p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-card font-semibold">Password</h2>
              <p className="text-meta text-fg-muted">Set a new password if this person forgot theirs.</p>
            </div>
            <ResetPasswordForm userId={u.id} />
          </Card>
          <Card className="max-w-xl space-y-4 border-danger/40 p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-card font-semibold text-danger-fg">Delete account</h2>
              <p className="text-meta text-fg-muted">
                Removes the account for good, with every note, its history, review schedule, quiz and every image this person uploaded. You cannot undo it, and you could not read any of it first.
              </p>
            </div>
            <DeleteUserForm userId={u.id} email={u.email} />
          </Card>
        </>
      )}
    </div>
  );
}
