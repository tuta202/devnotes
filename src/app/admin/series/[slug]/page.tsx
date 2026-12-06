import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SeriesOrderEditor } from "@/components/series-order-editor";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { getAdminSeries } from "@/lib/notes";
import { SLUG_RE } from "@/lib/text";

export const metadata: Metadata = { title: "Series order" };

export default async function SeriesOrderPage({ params }: PageProps<"/admin/series/[slug]">) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug) || slug.length > 100) notFound();
  const series = await getAdminSeries(slug);
  if (!series) notFound();

  const { title, posts } = series;

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={`${posts.length} ${posts.length === 1 ? "post" : "posts"}. Drag a post, or use its arrows, then save.`}
        actions={
          <>
            <Link href="/admin/series" className={buttonClass({ variant: "secondary" })}>All series</Link>
          </>
        }
      />

      <p className="text-meta text-fg-muted">
        The posts of a series, in the order you read them. The order is only for you: a shared note shows nothing about the series it belongs to.
      </p>

      {/* Keyed by the saved order: a server-side change (another tab, a post added) starts the editor again from the new state. */}
      <SeriesOrderEditor key={posts.map((p) => p.id).join(",")} slug={slug} posts={posts} />
    </div>
  );
}
