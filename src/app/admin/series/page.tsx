import type { Metadata } from "next";
import Link from "next/link";
import { IconChevronRight } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listAdminSeries } from "@/lib/notes";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesList() {
  const series = await listAdminSeries();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Series"
        description={series.length === 0 ? "Groups of posts read in a fixed order." : `${series.length} series. Open one to put its posts in order.`}
      />

      {series.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-fg-muted">
          No series yet. Give a post a series name in its editor and it appears here.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {series.map((s) => (
            <li key={s.series_slug}>
              <Link href={`/admin/series/${s.series_slug}`} className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-card font-semibold text-fg">{s.series_title}</span>
                  <span className="mt-1 block text-label text-fg-muted">
                    {s.note_count} {s.note_count === 1 ? "post" : "posts"} · {s.published_count} public · Edited {formatDate(s.last_updated)}
                  </span>
                </span>
                <span className="hidden text-meta font-medium text-fg-muted sm:block">Put in order</span>
                <IconChevronRight className="size-4 shrink-0 text-fg-subtle" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
