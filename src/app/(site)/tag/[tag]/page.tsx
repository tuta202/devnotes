import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostList } from "@/components/post-list";
import { listPublishedPage, listTags } from "@/lib/notes";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

// Tags that exist are built ahead; a tag used later is rendered on its first visit and then cached.
export async function generateStaticParams() {
  try {
    return (await listTags()).map(({ tag }) => ({ tag }));
  } catch {
    return [];
  }
}

const decode = (v: string) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

export async function generateMetadata({ params }: PageProps<"/tag/[tag]">): Promise<Metadata> {
  const { tag } = await params;
  return { title: `#${decode(tag)}` };
}

export default async function TagPage({ params }: PageProps<"/tag/[tag]">) {
  const tag = decode((await params).tag);
  const { total } = await listPublishedPage({ tag, page: 1, pageSize: 1 });
  if (total === 0) notFound();
  const base = `/tag/${encodeURIComponent(tag)}`;
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">Tag</p>
        <h1 className="text-3xl font-semibold tracking-tight text-fg">#{tag}</h1>
        <p className="text-body text-fg-muted">{total} {total === 1 ? "post" : "posts"}</p>
      </header>
      <PostList tag={tag} page={1} hrefFor={(p) => (p === 1 ? base : `${base}/page/${p}`)} empty={null} />
    </div>
  );
}
