import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { IconDownload, IconEdit, IconExternal, IconEye, IconPlus } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { cn } from "@/lib/cn";
import { NOTE_STATUSES, STATUS_LABEL, type NoteStatus } from "@/lib/note-schema";
import { ADMIN_NOTES_PER_PAGE, countNotesByStatus, listAllNotes } from "@/lib/notes";
import { clampPage, pageCount, parsePage } from "@/lib/paging";
import { formatDate } from "@/lib/text";

const TONE = { private: "neutral", unlisted: "warning" } as const;

function pick(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const statusParam = pick(sp.status);
  const status = NOTE_STATUSES.find((s) => s === statusParam) as NoteStatus | undefined;
  const q = pick(sp.q)?.slice(0, 100) ?? "";
  const wanted = parsePage(pick(sp.page));
  const [first, counts] = await Promise.all([listAllNotes({ status, q, page: wanted }), countNotesByStatus()]);
  let { rows: notes, total } = first;
  let page = wanted;
  // A link to a page past the end (posts were deleted since) comes back empty and without a total: take the total from
  // the first page and show the last page instead.
  if (notes.length === 0 && wanted > 1) {
    const head = await listAllNotes({ status, q, page: 1 });
    page = clampPage(wanted, pageCount(head.total, ADMIN_NOTES_PER_PAGE));
    ({ rows: notes, total } = page === 1 ? head : await listAllNotes({ status, q, page }));
  }
  const pages = pageCount(total, ADMIN_NOTES_PER_PAGE);

  const count = (s?: NoteStatus) => (s ? counts[s] : counts.all);
  const filters: { key: NoteStatus | undefined; label: string }[] = [
    { key: undefined, label: "All" },
    ...NOTE_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s] })),
  ];
  const href = (s?: NoteStatus, n = 1) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    if (n > 1) p.set("page", String(n));
    const qs = p.toString();
    return qs ? `/admin?${qs}` : "/admin";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Posts"
        description={`${counts.all} ${counts.all === 1 ? "post" : "posts"}, ${count("unlisted")} shared with a link.`}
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <Link
              key={f.label}
              href={href(f.key)}
              aria-current={status === f.key ? "page" : undefined}
              className={cn(
                "rounded-full px-3 py-1 text-meta font-medium transition-colors",
                status === f.key ? "bg-brand text-on-brand" : "bg-surface-2 text-fg-muted hover:text-fg",
              )}
            >
              {f.label} <span className="opacity-70">{count(f.key)}</span>
            </Link>
          ))}
        </nav>
      </div>

      {notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-fg-muted">
          {counts.all === 0 ? "No posts yet. Click “New post” to start." : "No posts match this filter."}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {notes.map((n) => (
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
                  {n.tags.length > 0 && <span className="truncate">{n.tags.map((t) => `#${t}`).join(" ")}</span>}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link href={`/admin/${n.id}/read`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                  <IconEye className="size-4" /> Read
                </Link>
                <Link href={`/admin/${n.id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                  <IconEdit className="size-4" /> Edit
                </Link>
                {n.status !== "private" && (
                  <Link href={`/p/${n.slug}`} target="_blank" aria-label={`Shared page of ${n.title}`} title="Open the shared page" className={buttonClass({ variant: "ghost", size: "sm" })}>
                    <IconExternal className="size-4" />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Pagination page={page} pages={pages} total={total} unit={total === 1 ? "post" : "posts"} label="Pages of posts" href={(n) => href(status, n)} />
    </div>
  );
}
