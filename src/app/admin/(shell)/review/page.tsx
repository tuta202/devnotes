import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { IconCheck, IconClock } from "@/components/ui/icons";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { daysBetween, describeDays, todayLocal } from "@/lib/review";
import { listReviews, type ReviewRow } from "@/lib/reviews";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Review" };

function when(row: ReviewRow, today: string) {
  const d = daysBetween(today, row.due_on);
  if (d < 0) return { label: `${-d} ${-d === 1 ? "day" : "days"} overdue`, tone: "danger" as const };
  if (d === 0) return { label: "Due today", tone: "warning" as const };
  return { label: `In ${describeDays(d)}`, tone: "neutral" as const };
}

function Row({ row, today }: { row: ReviewRow; today: string }) {
  const w = when(row, today);
  return (
    <li>
      <Link href={`/admin/review/${row.note_id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-surface-2">
        <span className="line-clamp-2 min-w-0 basis-full break-words font-medium text-fg sm:line-clamp-1 sm:flex-1 sm:basis-0">{row.notes?.title ?? "(deleted post)"}</span>
        {row.notes && row.notes.tags.length > 0 && <span className="hidden text-label text-fg-muted sm:inline">{row.notes.tags.map((t) => `#${t}`).join(" ")}</span>}
        <span className="text-label text-fg-subtle">{row.last_reviewed_on ? `Last read ${formatDate(row.last_reviewed_on)}` : "Not read again yet"}</span>
        <Badge tone={w.tone}>{w.label}</Badge>
      </Link>
    </li>
  );
}

export default async function ReviewPage({ searchParams }: PageProps<"/admin/review">) {
  const sp = await searchParams;
  const done = sp.done !== undefined;
  const today = todayLocal();
  const rows = (await listReviews()).filter((r) => r.notes);
  const due = rows.filter((r) => r.due_on <= today);
  const upcoming = rows.filter((r) => r.due_on > today);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Review"
        description={
          rows.length === 0
            ? "Posts you want to remember appear here when they are due to be read again."
            : `${due.length} to read today, ${upcoming.length} scheduled later.`
        }
        actions={
          due.length > 0 ? (
            <Link href={`/admin/review/${due[0].note_id}`} className={buttonClass()}>
              <IconClock className="size-4" /> Start reviewing
            </Link>
          ) : undefined
        }
      />

      {done && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-success-subtle p-4 text-body font-medium text-success-fg">
          <IconCheck className="size-5" /> All caught up. Nothing else is due today.
        </p>
      )}

      {rows.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-border p-8 text-fg-muted">
          <p className="font-medium text-fg">Nothing is scheduled yet.</p>
          <p>
            Open a post in the editor and turn on <strong>Remind me to read this again</strong>. It will come back here after 1, 3, 7, 14, 30, 60 and then every 120 days. After
            reading it you say how well you remembered it, and the gap adapts.
          </p>
          <Link href="/admin" className={buttonClass({ variant: "secondary" })}>
            Go to posts
          </Link>
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <SectionTitle>Due now</SectionTitle>
            {due.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-fg-muted">Nothing to read today.</p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {due.map((r) => (
                  <Row key={r.note_id} row={r} today={today} />
                ))}
              </ul>
            )}
          </section>

          {upcoming.length > 0 && (
            <section className="space-y-3">
              <SectionTitle>Coming up</SectionTitle>
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {upcoming.map((r) => (
                  <Row key={r.note_id} row={r} today={today} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
