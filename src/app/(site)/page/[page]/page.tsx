import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PostList, laterPages } from "@/components/post-list";
import { parsePage } from "@/lib/paging";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

export async function generateStaticParams() {
  return laterPages();
}

/** "2" -> 2; anything that is not a whole number from 1 is not a page. */
const numberOf = (raw: string) => (/^\d{1,6}$/.test(raw) ? parsePage(raw) : null);

export async function generateMetadata({ params }: PageProps<"/page/[page]">): Promise<Metadata> {
  const n = numberOf((await params).page);
  return { title: n ? `Posts, page ${n}` : "Posts" };
}

export default async function PostsPage({ params }: PageProps<"/page/[page]">) {
  const n = numberOf((await params).page);
  if (!n) notFound();
  if (n === 1) redirect("/"); // the first page lives at the home address
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-fg">All posts</h1>
      <PostList page={n} hrefFor={(p) => (p === 1 ? "/" : `/page/${p}`)} empty={null} />
    </div>
  );
}
