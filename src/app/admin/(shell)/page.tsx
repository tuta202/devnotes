import type { Metadata } from "next";
import Link from "next/link";
import { PostList } from "@/components/admin/post-list";
import { buttonClass } from "@/components/ui/button";
import { IconBookmark, IconPlus } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { BOOKMARKED_PARAM, parseBookmarkedParam } from "@/lib/bookmarks";
import { cn } from "@/lib/cn";
import { NOTE_STATUSES, STATUS_LABEL, type NoteStatus } from "@/lib/note-schema";
import { ADMIN_NOTES_PER_PAGE, MAX_SEARCH_LENGTH, countBookmarkedNotes, countNotesByStatus, listAllNotes, listOwnTagCounts, listSeriesTitles } from "@/lib/notes";
import { clampPage, pageCount, parsePage } from "@/lib/paging";
import { MAX_TAG_LENGTH } from "@/lib/text";

export const metadata: Metadata = { title: "Posts" };

/** Tags shown as filters before the rest are folded away. */
const TAGS_SHOWN = 14;

function pick(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

type Filters = { status?: NoteStatus; tag?: string; q: string; bookmarked: boolean };

/** The list's address for some filters and a page: every filter that is set stays in it. */
function listHref({ status, tag, q, bookmarked }: Filters, page = 1) {
  const p = new URLSearchParams();
  if (bookmarked) p.set(BOOKMARKED_PARAM, "1");
  if (status) p.set("status", status);
  if (tag) p.set("tag", tag);
  if (q) p.set("q", q);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return qs ? `/admin?${qs}` : "/admin";
}

const chip = (active: boolean) =>
  cn("rounded-full px-3 py-1 text-meta font-medium transition-colors", active ? "bg-brand text-on-brand" : "bg-surface-2 text-fg-muted hover:text-fg");

export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const statusParam = pick(sp.status);
  const status = NOTE_STATUSES.find((s) => s === statusParam) as NoteStatus | undefined;
  const q = pick(sp.q)?.trim().slice(0, MAX_SEARCH_LENGTH) ?? "";
  const tag = pick(sp.tag)?.trim().slice(0, MAX_TAG_LENGTH) || undefined;
  const bookmarked = parseBookmarkedParam(sp[BOOKMARKED_PARAM]);
  const filters: Filters = { status, tag, q, bookmarked };
  const wanted = parsePage(pick(sp.page));
  const [first, counts, tagCounts, seriesTitles, bookmarkCount] = await Promise.all([listAllNotes({ status, tag, q, bookmarked, page: wanted }), countNotesByStatus(), listOwnTagCounts(), listSeriesTitles(), countBookmarkedNotes()]);
  let { rows: notes, total } = first;
  let page = wanted;
  // A link to a page past the end (posts were deleted since) comes back empty and without a total: take the total from
  // the first page and show the last page instead.
  if (notes.length === 0 && wanted > 1) {
    const head = await listAllNotes({ status, tag, q, bookmarked, page: 1 });
    page = clampPage(wanted, pageCount(head.total, ADMIN_NOTES_PER_PAGE));
    ({ rows: notes, total } = page === 1 ? head : await listAllNotes({ status, tag, q, bookmarked, page }));
  }
  const pages = pageCount(total, ADMIN_NOTES_PER_PAGE);
  const narrowed = Boolean(q || tag || status || bookmarked);

  // "Shared" only means something once a post is shared: until then every post is private and the chips would only be noise.
  const showStatus = counts.unlisted > 0 || status !== undefined;
  const statusChips: { key: NoteStatus | undefined; label: string; count: number }[] = [
    { key: undefined, label: "All", count: counts.all },
    ...NOTE_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], count: counts[s] })),
  ];
  // Like the status chips, "Bookmarked" only shows once there is something to filter by (or while it is on, so it can be switched off).
  const showBookmarks = bookmarkCount > 0 || bookmarked;
  const shownTags = tagCounts.slice(0, TAGS_SHOWN);
  // The tag being filtered is always visible, even when it is not among the most used.
  if (tag && !shownTags.some((t) => t.tag === tag)) shownTags.push({ tag, count: tagCounts.find((t) => t.tag === tag)?.count ?? 0 });
  const moreTags = tagCounts.filter((t) => !shownTags.some((s) => s.tag === t.tag));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Posts"
        description={`${counts.all} ${counts.all === 1 ? "post" : "posts"}${counts.unlisted > 0 ? `, ${counts.unlisted} shared with a link` : ""}.`}
        actions={
          <>
            <Link href="/admin/new" className={buttonClass()}>
              <IconPlus className="size-4" /> New post
            </Link>
          </>
        }
      />

      {(showStatus || showBookmarks || tagCounts.length > 0) && (
        <div className="space-y-3">
          {tagCounts.length > 0 && (
            <nav aria-label="Filter by tag" className="flex flex-wrap items-center gap-1.5">
              {shownTags.map((t) => (
                <Link key={t.tag} href={listHref({ ...filters, tag: tag === t.tag ? undefined : t.tag })} aria-current={tag === t.tag ? "page" : undefined} className={chip(tag === t.tag)}>
                  #{t.tag} <span className="opacity-70">{t.count}</span>
                </Link>
              ))}
              {moreTags.length > 0 && (
                <details className="contents">
                  <summary className="cursor-pointer rounded-full bg-surface-2 px-3 py-1 text-meta font-medium text-fg-muted hover:text-fg">+{moreTags.length} more tags</summary>
                  <div className="flex basis-full flex-wrap gap-1.5 pt-1.5">
                    {moreTags.map((t) => (
                      <Link key={t.tag} href={listHref({ ...filters, tag: t.tag })} className={chip(false)}>
                        #{t.tag} <span className="opacity-70">{t.count}</span>
                      </Link>
                    ))}
                  </div>
                </details>
              )}
            </nav>
          )}
          {(showStatus || showBookmarks) && (
            <nav aria-label="Filter by status and bookmarks" className="flex flex-wrap items-center gap-1.5">
              {showStatus &&
                statusChips.map((f) => (
                  <Link key={f.label} href={listHref({ ...filters, status: f.key })} aria-current={status === f.key ? "page" : undefined} className={chip(status === f.key)}>
                    {f.label} <span className="opacity-70">{f.count}</span>
                  </Link>
                ))}
              {showStatus && showBookmarks && <span aria-hidden className="mx-1 h-4 w-px bg-border" />}
              {showBookmarks && (
                <Link href={listHref({ ...filters, bookmarked: !bookmarked })} aria-current={bookmarked ? "page" : undefined} className={cn(chip(bookmarked), "inline-flex items-center gap-1.5")}>
                  <IconBookmark filled={bookmarked} className="size-3.5" /> Bookmarked <span className="opacity-70">{bookmarkCount}</span>
                </Link>
              )}
            </nav>
          )}
        </div>
      )}

      {narrowed && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-fg-muted" role="status">
          <span>
            <span className="tabular-nums font-medium text-fg">{total.toLocaleString("en-US")}</span> {total === 1 ? "post" : "posts"}
            {q && <> matching “{q}”</>}
            {tag && <> tagged #{tag}</>}
            {status && <> · {STATUS_LABEL[status]}</>}
            {bookmarked && <> · bookmarked</>}
          </span>
          <Link href="/admin" className="font-medium underline underline-offset-2 hover:text-fg">
            Show all posts
          </Link>
        </p>
      )}

      {notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-fg-muted">
          {counts.all === 0 ? "No posts yet. Click “New post” to start." : bookmarked && !q && !tag && !status ? "No bookmarks yet. Use the bookmark button on a post to keep it here." : q ? `Nothing matches “${q}”. Search looks at titles and at the text, and a word must be whole (“kube” finds a title, not the middle of a word in the text).` : "No posts match this filter."}
        </p>
      ) : (
        <PostList
          // a new list (other page or filters) starts with nothing selected
          key={listHref(filters, page)}
          notes={notes}
          total={total}
          seriesTitles={seriesTitles}
          filters={{ status, tag, q, bookmarked }}
          tagHrefs={Object.fromEntries(notes.flatMap((n) => n.tags).map((t) => [t, listHref({ ...filters, tag: t })]))}
        />
      )}

      <Pagination page={page} pages={pages} total={total} unit={total === 1 ? "post" : "posts"} label="Pages of posts" href={(n) => listHref(filters, n)} />
    </div>
  );
}
