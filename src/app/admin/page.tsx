import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { IconDownload, IconEdit, IconExternal, IconPlus, IconSearch } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { NOTE_STATUSES, STATUS_LABEL, type NoteStatus } from "@/lib/note-schema";
import { listAllNotes } from "@/lib/notes";
import { formatDate } from "@/lib/text";

const TONE = { private: "neutral", unlisted: "warning", published: "success" } as const;

function pick(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const statusParam = pick(sp.status);
  const status = NOTE_STATUSES.find((s) => s === statusParam) as NoteStatus | undefined;
  const q = pick(sp.q)?.slice(0, 100) ?? "";
  const [notes, all] = await Promise.all([listAllNotes({ status, q }), listAllNotes()]);

  const count = (s?: NoteStatus) => (s ? all.filter((n) => n.status === s).length : all.length);
  const filters: { key: NoteStatus | undefined; label: string }[] = [
    { key: undefined, label: "Tất cả" },
    ...NOTE_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s] })),
  ];
  const href = (s?: NoteStatus) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    const qs = p.toString();
    return qs ? `/admin?${qs}` : "/admin";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bài viết"
        description={`${all.length} bài, ${count("published")} đã đăng công khai.`}
        actions={
          <>
            {all.length > 0 && (
              // eslint-disable-next-line @next/next/no-html-link-for-pages -- a file download (route handler), not a page
              <a href="/admin/export" className={buttonClass({ variant: "secondary" })}>
                <IconDownload className="size-4" /> Xuất tất cả (.zip)
              </a>
            )}
            <Link href="/admin/new" className={buttonClass()}>
              <IconPlus className="size-4" /> Viết bài mới
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-1.5">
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
        <form action="/admin" role="search" className="relative sm:w-64">
          {status && <input type="hidden" name="status" value={status} />}
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input type="search" name="q" defaultValue={q} placeholder="Tìm theo tiêu đề…" aria-label="Tìm theo tiêu đề" maxLength={100} className="pl-9" />
        </form>
      </div>

      {notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-fg-muted">
          {all.length === 0 ? "Chưa có bài nào. Bấm “Viết bài mới” để bắt đầu." : "Không có bài nào khớp bộ lọc."}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {notes.map((n) => (
            <li key={n.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <Link href={`/admin/${n.id}`} className="block truncate text-card font-semibold text-fg hover:underline">
                  {n.title}
                </Link>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-fg-muted">
                  <Badge tone={TONE[n.status]}>{STATUS_LABEL[n.status]}</Badge>
                  <span>Sửa {formatDate(n.updated_at)}</span>
                  {n.tags.length > 0 && <span className="truncate">{n.tags.map((t) => `#${t}`).join(" ")}</span>}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link href={`/admin/${n.id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                  <IconEdit className="size-4" /> Sửa
                </Link>
                {n.status !== "private" && (
                  <Link href={`/p/${n.slug}`} target="_blank" className={buttonClass({ variant: "ghost", size: "sm" })}>
                    <IconExternal className="size-4" /> Xem
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
