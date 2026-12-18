import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconPlus } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { requireOwnerPage } from "@/lib/admin-guard";
import { formatDate } from "@/lib/text";
import { LocalDateTime } from "@/components/local-time";

export const metadata: Metadata = { title: "People" };

type UserRow = { id: string; email: string; created_at: string; last_active: string | null; is_admin: boolean };
type AiRow = { user_id: string; ai_per_day: number; used_today: number; calls_7d: number; tokens_7d: number | string };
type AuditRow = { at: string; actor_email: string | null; action: string; target_email: string | null; details: Record<string, unknown> };

const ACTION_LABEL: Record<string, string> = {
  user_created: "created the account of",
  password_reset: "reset the password of",
  ai_limit_changed: "changed the AI allowance of",
  email_changed: "changed the email of",
  user_deleted: "deleted the account of",
};

export default async function PeoplePage({ searchParams }: PageProps<"/admin/users">) {
  const { supabase } = await requireOwnerPage();
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.slice(0, 100) ?? "";
  const deleted = sp.deleted !== undefined;

  const [{ data, error }, { data: audit }, { data: aiRows }] = await Promise.all([supabase.rpc("admin_list_users"), supabase.rpc("admin_list_audit", { p_limit: 15 }), supabase.rpc("admin_ai_overview")]);
  const aiById = new Map(((aiRows as AiRow[] | null) ?? []).map((r) => [r.user_id, r]));
  if (error) return <p role="alert" className="rounded-xl bg-danger-subtle p-3 text-meta text-danger-fg">Could not load the people.</p>;

  const all = data as UserRow[];
  const needle = q.trim().toLowerCase();
  const users = all.filter((u) => !needle || u.email.toLowerCase().includes(needle));
  const entries = (audit as AuditRow[] | null) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="People"
        description={`${all.length} ${all.length === 1 ? "account" : "accounts"}. Everybody has a notebook of their own: you cannot read anybody else's notes, and nobody can read yours.`}
        actions={
          <Link href="/admin/users/new" className={buttonClass({ size: "md" })}>
            <IconPlus className="size-4" /> Add person
          </Link>
        }
      />

      {deleted && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Account deleted, with its notes and images.</p>}

      <form role="search" className="max-w-sm">
        <Input type="search" name="q" defaultValue={q} placeholder="Search by email" aria-label="Search people by email" />
      </form>

      <Card className="overflow-hidden p-0">
        {users.length === 0 ? (
          <p className="p-8 text-center text-meta text-fg-muted">Nobody matches.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {users.map((u) => (
              <li key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 lg:grid-cols-[minmax(0,2fr)_8rem_10.5rem_8rem_6rem] sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-meta font-semibold">{u.email}</p>
                  <p className="text-label text-fg-muted lg:hidden">
                    {u.is_admin ? "Owner" : "Person"} · joined {formatDate(u.created_at)} · {u.last_active ? <>active <LocalDateTime iso={u.last_active} hourOnly /></> : "never signed in"} · {u.is_admin ? "AI: no limit" : `AI: ${aiById.get(u.id)?.used_today ?? 0}/${aiById.get(u.id)?.ai_per_day ?? 0} today`}
                  </p>
                </div>
                <span className="hidden min-w-0 text-meta text-fg-muted lg:block">Joined {formatDate(u.created_at)}</span>
                <span className="hidden min-w-0 text-meta text-fg-muted lg:block">{u.last_active ? <>Active <LocalDateTime iso={u.last_active} hourOnly /></> : "Never signed in"}</span>
                <span className="hidden min-w-0 text-meta tabular-nums text-fg-muted lg:block">
                  {u.is_admin ? "AI: no limit" : `AI: ${aiById.get(u.id)?.used_today ?? 0}/${aiById.get(u.id)?.ai_per_day ?? 0} today`}
                </span>
                {u.is_admin ? (
                  <span className="justify-self-end text-meta font-semibold text-brand-fg lg:justify-self-start">Owner</span>
                ) : (
                  <Link href={`/admin/users/${u.id}`} className={buttonClass({ size: "sm", variant: "secondary", className: "justify-self-end lg:w-full" })}>
                    Manage
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {entries.length > 0 && (
        <section className="space-y-3" aria-labelledby="activity-title">
          <h2 id="activity-title" className="text-section font-semibold tracking-tight">Recent activity</h2>
          <Card className="overflow-hidden p-0">
            <ul className="divide-y divide-border-subtle">
              {entries.map((a, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-2 px-4 py-2.5 text-meta sm:px-5">
                  <time dateTime={a.at} className="w-24 shrink-0 text-fg-muted tabular-nums">
                    {formatDate(a.at)}
                  </time>
                  <span className="min-w-0">
                    <span className="font-medium">{a.actor_email ?? "The owner"}</span> {ACTION_LABEL[a.action] ?? a.action} <span className="font-medium">{a.target_email ?? "?"}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
