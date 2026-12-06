import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SeriesOrderEditor } from "@/components/series-order-editor";
import { PageHeader } from "@/components/ui/page-header";
import { RenameSeries } from "@/components/admin/rename-series";
import { getAdminSeries, listSeriesTitles } from "@/lib/notes";
import { SLUG_RE } from "@/lib/text";

export const metadata: Metadata = { title: "Series order" };

export default async function SeriesOrderPage({ params }: PageProps<"/admin/series/[slug]">) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug) || slug.length > 100) notFound();
  const [series, allTitles] = await Promise.all([getAdminSeries(slug), listSeriesTitles()]);
  if (!series) notFound();

  const { title, posts } = series;
  const otherTitles = allTitles.filter((t) => t !== title);

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={`${posts.length} ${posts.length === 1 ? "post" : "posts"} · the order is only for you: a shared note shows nothing about its series.`}
        actions={<RenameSeries slug={slug} title={title} />}
      />

      {/* Keyed by the saved order: a server-side change (another tab, a post added) starts the editor again from the new state. */}
      <SeriesOrderEditor key={posts.map((p) => p.id).join(",")} slug={slug} posts={posts} otherTitles={otherTitles} />
    </div>
  );
}
