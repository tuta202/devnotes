import { notFound } from "next/navigation";
import { NoteCard } from "@/components/note-card";
import { Pagination } from "@/components/ui/pagination";
import { POSTS_PER_PAGE, listPublishedPage } from "@/lib/notes";
import { pageCount } from "@/lib/paging";

/**
 * One page of published notes with the Previous / Next links, for the home page and for a tag. A page past the end (a
 * stale link) is a 404. `hrefFor(1)` is the first page's address, so page 1 keeps its short URL.
 */
export async function PostList({ tag, page, hrefFor, empty }: { tag?: string; page: number; hrefFor: (page: number) => string; empty: React.ReactNode }) {
  const { items, total } = await listPublishedPage({ tag, page });
  const pages = pageCount(total, POSTS_PER_PAGE);
  if (page > pages) notFound();

  if (items.length === 0) return <>{empty}</>;
  return (
    <div className="space-y-6">
      <div className="grid gap-4">
        {items.map((n) => (
          <NoteCard key={n.slug} note={n} />
        ))}
      </div>
      <Pagination page={page} pages={pages} total={total} unit={total === 1 ? "post" : "posts"} label="Pages of posts" href={hrefFor} />
    </div>
  );
}

/** The numbers of the pages after the first, for generateStaticParams (a page that appears later is rendered when first visited). */
export async function laterPages(tag?: string): Promise<{ page: string }[]> {
  try {
    const { total } = await listPublishedPage({ tag, page: 1, pageSize: 1 });
    const pages = pageCount(total, POSTS_PER_PAGE);
    return Array.from({ length: Math.max(0, pages - 1) }, (_, i) => ({ page: String(i + 2) }));
  } catch {
    return [];
  }
}
