import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PostList, laterPages } from "@/components/post-list";
import { listPublishedPage, listTags } from "@/lib/notes";
import { parsePage } from "@/lib/paging";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

// Pages after the first of every tag that has them; a page that appears later is rendered on its first visit.
export async function generateStaticParams() {
  try {
    const tags = await listTags();
    const lists = await Promise.all(tags.map(async ({ tag }) => (await laterPages(tag)).map(({ page }) => ({ tag, page }))));
    return lists.flat();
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
const numberOf = (raw: string) => (/^\d{1,6}$/.test(raw) ? parsePage(raw) : null);

export async function generateMetadata({ params }: PageProps<"/tag/[tag]/page/[page]">): Promise<Metadata> {
  const { tag, page } = await params;
  const n = numberOf(page);
  return { title: n ? `#${decode(tag)}, page ${n}` : `#${decode(tag)}` };
}

export default async function TagPostsPage({ params }: PageProps<"/tag/[tag]/page/[page]">) {
  const p = await params;
  const tag = decode(p.tag);
  const n = numberOf(p.page);
  const base = `/tag/${encodeURIComponent(tag)}`;
  if (!n) notFound();
  if (n === 1) redirect(base); // the first page lives at the tag's own address
  const { total } = await listPublishedPage({ tag, page: 1, pageSize: 1 });
  if (total === 0) notFound();
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">Tag</p>
        <h1 className="text-3xl font-semibold tracking-tight text-fg">#{tag}</h1>
        <p className="text-body text-fg-muted">{total} {total === 1 ? "post" : "posts"}</p>
      </header>
      <PostList tag={tag} page={n} hrefFor={(q) => (q === 1 ? base : `${base}/page/${q}`)} empty={null} />
    </div>
  );
}
