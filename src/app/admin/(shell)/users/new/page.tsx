import type { Metadata } from "next";
import { CreateUserForm } from "@/components/admin/create-user-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireOwnerPage } from "@/lib/admin-guard";

export const metadata: Metadata = { title: "New person" };

export default async function NewUserPage() {
  await requireOwnerPage();
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="New person" description="Create an account for somebody you invite. They get an empty notebook of their own, and choose their own password when they first sign in." />
      <Card className="p-5 sm:p-6">
        <CreateUserForm />
      </Card>
    </div>
  );
}
