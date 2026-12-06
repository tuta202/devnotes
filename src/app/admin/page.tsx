import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { IconDownload, IconEdit, IconExternal, IconEye, IconPlus } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { cn } from "@/lib/cn";
import { NOTE_STATUSES, STATUS_LABEL, type NoteStatus } from "@/lib/note-schema";
import { ADMIN_NOTES_PER_PAGE, MAX_SEARCH_LENGTH, countNotesByStatus, listAllNotes, listOwnTagCounts } from "@/lib/notes";
import { clampPage, pageCount, parsePage } from "@/lib/paging";
import { parseSnippet } from "@/lib/snippet";
import { MAX_TAG_LENGTH, formatDate } from "@/lib/text";

export const metadata: Metadata = { title: "Posts" };

const TONE = { private: "neutral", unlisted: "warning" } as const;
/** Tags shown as filters before the rest are folded away. */
const TAGS_SHOWN = 14;

function pick(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

type Filters = { status?: NoteStatus; tag?: string; q: string };

/** The list's address for some filters and a page: every filter that is set stays in it. */
function listHref({ status, tag, q }: Filters, page = 1) {
  const p = new URLSearchParams();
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
  const filters: Filters = { status, tag, q };
  const wanted = parsePage(pick(sp.page));
  const [first, counts, tagCounts] = await Promise.all([listAllNotes({ status, tag, q, page: wanted }), countNotesByStatus(), listOwnTagCounts()]);
  let { rows: notes, total } = first;
  let page = wanted;
  // A link to a page past the end (posts were deleted since) comes back empty and without a total: take the total from
  // the first page and show the last page instead.
  if (notes.length === 0 && wanted > 1) {
    const head = await listAllNotes({ status, tag, q, page: 1 });
    page = clampPage(wanted, pageCount(head.total, ADMIN_NOTES_PER_PAGE));
    ({ rows: notes, total } = page === 1 ? head : await listAllNotes({ status, tag, q, page }));
  }
  const pages = pageCount(total, ADMIN_NOTES_PER_PAGE);
  const narrowed = Boolean(q || tag || status);

  // "Shared" only means something once a post is shared: until then every post is private and the chips would only be noise.
  const showStatus = counts.unlisted > 0 || status !== undefined;
  const statusChips: { key: NoteStatus | undefined; label: string; count: number }[] = [
    { key: undefined, label: "All", count: counts.all },
    ...NOTE_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], count: counts[s] })),
  ];
  const shownTags = tagCounts.slice(0, TAGS_SHOWN);
  // The tag being filtered is always visible, even when it is not among the most used.
  if (tag && !shownTags.some((t) => t.tag === tag)) shownTags.push({ tag, count: tagCounts.find((t) => t.tag === tag)?.count ?? 0 });
  const moreTags = tagCounts.filter((t) => !shownTags.some((s) => s.tag === t.tag));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Posts"
        description={`${counts.all} ${counts.all === 1 ? "post" : "posts"}${counts.unlisted > 0 ? `, ${counts.unlisted} shared with a link` : ""}.`}
        actions={
          <>
            {counts.all > 0 && (
              // eslint-disable-next-line @next/next/no-html-link-for-pages -- a file download (route handler), not a page
              <a href="/admin/export" className={buttonClass({ variant: "secondary" })}>
                <IconDownload className="size-4" /> Export all (.zip)
              </a>
            )}
            <Link href="/admin/new" className={buttonClass()}>
              <IconPlus className="size-4" /> New post
            </Link>
          </>
        }
      />

      {(showStatus || tagCounts.length > 0) && (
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
          {showStatus && (
            <nav aria-label="Filter by status" className="flex flex-wrap gap-1.5">
              {statusChips.map((f) => (
                <Link key={f.label} href={listHref({ ...filters, status: f.key })} aria-current={status === f.key ? "page" : undefined} className={chip(status === f.key)}>
                  {f.label} <span className="opacity-70">{f.count}</span>
                </Link>
              ))}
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
          </span>
          <Link href="/admin" className="font-medium underline underline-offset-2 hover:text-fg">
            Show all posts
          </Link>
        </p>
      )}

      {notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-fg-muted">
          {counts.all === 0 ? "No posts yet. Click “New post” to start." : q ? `Nothing matches “${q}”. Search looks at titles and at the text, and a word must be whole (“kube” finds a title, not the middle of a word in the text).` : "No posts match this filter."}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {notes.map((n) => {
            const passage = parseSnippet(n.snippet);
            return (
              <li key={n.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <Link href={`/admin/${n.id}/read`} className="block truncate text-card font-semibold text-fg hover:underline">
                    {n.title}
                  </Link>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-fg-muted">
                    <Badge tone={TONE[n.status]}>{STATUS_LABEL[n.status]}</Badge>
                    <span>Edited {formatDate(n.updated_at)}</span>
                    {n.series_slug && (
                      <Link href={`/admin/series/${n.series_slug}`} className="truncate hover:text-fg hover:underline" title="Put the posts of this series in order">
                        Series: {n.series_title}{n.series_order !== null && <> · #{n.series_order}</>}
                      </Link>
                    )}
                    {n.tags.map((t) => (
                      <Link key={t} href={listHref({ ...filters, tag: t })} className="hover:text-fg hover:underline" title={`Posts tagged ${t}`}>
                        #{t}
                      </Link>
                    ))}
                  </p>
                  {passage.length > 0 && (
                    <p className="line-clamp-2 text-meta text-fg-muted">
                      {passage.map((part, i) =>
                        part.hit ? (
                          <mark key={i} className="rounded-sm bg-warning-subtle px-0.5 text-warning-fg">
                            {part.text}
                          </mark>
                        ) : (
                          <span key={i}>{part.text}</span>
                        ),
                      )}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Link href={`/admin/${n.id}/read`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                    <IconEye className="size-4" /> Read
                  </Link>
                  <Link href={`/admin/${n.id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                    <IconEdit className="size-4" /> Edit
                  </Link>
                  {n.share_token && (
                    <Link href={`/p/${n.share_token}`} target="_blank" aria-label={`Shared page of ${n.title}`} title="Open the shared page" className={buttonClass({ variant: "ghost", size: "sm" })}>
                      <IconExternal className="size-4" />
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination page={page} pages={pages} total={total} unit={total === 1 ? "post" : "posts"} label="Pages of posts" href={(n) => listHref(filters, n)} />
    </div>
  );
}
