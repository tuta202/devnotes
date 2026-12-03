import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SeriesOrderEditor } from "@/components/series-order-editor";
import { buttonClass } from "@/components/ui/button";
import { IconExternal } from "@/components/ui/icons";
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
  const publicCount = posts.filter((p) => p.status === "published").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={`${posts.length} ${posts.length === 1 ? "post" : "posts"}, ${publicCount} public. Drag a post, or use its arrows, then save.`}
        actions={
          <>
            <Link href="/admin/series" className={buttonClass({ variant: "secondary" })}>All series</Link>
            {publicCount > 0 && (
              <Link href={`/series/${slug}`} target="_blank" className={buttonClass({ variant: "ghost" })}>
                <IconExternal className="size-4" /> View public page
              </Link>
            )}
          </>
        }
      />

      <p className="text-meta text-fg-muted">
        Readers get the public posts in this order. Private and unlisted posts keep their place too, so they fall into position when you publish them.
      </p>

      {/* Keyed by the saved order: a server-side change (another tab, a post added) starts the editor again from the new state. */}
      <SeriesOrderEditor key={posts.map((p) => p.id).join(",")} slug={slug} posts={posts} />
    </div>
  );
}
