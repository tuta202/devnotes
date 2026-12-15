import type { Metadata } from "next";
import Link from "next/link";
import { IconCheck, IconChevronRight } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { countReadBySeries, listAdminSeries } from "@/lib/notes";
import { orElse } from "@/lib/or-else";
import { formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesList() {
  // a failure to count the read posts only hides the progress, not the series
  const [series, readBy] = await Promise.all([listAdminSeries(), countReadBySeries().catch(orElse<Record<string, number>>({}, "series: read marks not counted"))]);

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
                    {s.note_count} {s.note_count === 1 ? "post" : "posts"} · Edited {formatDate(s.last_updated)}
                    {(readBy[s.series_slug] ?? 0) > 0 && (
                      <span className="ml-3 inline-flex items-center gap-1 text-success-fg">
                        <IconCheck className="size-3.5" /> {readBy[s.series_slug] >= s.note_count ? "All read" : `${readBy[s.series_slug]} of ${s.note_count} read`}
                      </span>
                    )}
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
