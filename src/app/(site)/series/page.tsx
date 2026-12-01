import type { Metadata } from "next";
import Link from "next/link";
import { listSeries } from "@/lib/notes";
import { formatDate } from "@/lib/text";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away
export const metadata: Metadata = { title: "Series" };

export default async function SeriesIndex() {
  const series = await listSeries();
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight text-fg">Series</h1>
        <p className="text-body text-fg-muted">Các chuỗi bài viết đọc theo thứ tự.</p>
      </header>
      {series.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-fg-muted">Chưa có series nào.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {series.map((s) => (
            <article key={s.series_slug} className="relative rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-fg-subtle">
              <h2 className="text-section font-semibold tracking-tight text-fg">
                <Link href={`/series/${s.series_slug}`} className="after:absolute after:inset-0 after:rounded-2xl">
                  {s.series_title}
                </Link>
              </h2>
              <p className="mt-1 text-meta text-fg-muted">
                {s.note_count} bài{s.last_published && ` · cập nhật ${formatDate(s.last_published)}`}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
