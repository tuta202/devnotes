"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteNotes, findMatchingNoteIds, makeNotesPrivate } from "@/app/admin/bulk-actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconDownload, IconEdit, IconExternal, IconEye, IconTrash } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { MAX_BULK } from "@/lib/bulk";
import { STATUS_LABEL } from "@/lib/note-schema";
import { parseSnippet } from "@/lib/snippet";
import { formatDate } from "@/lib/text";
import type { AdminNoteRow } from "@/lib/notes";

const TONE = { private: "neutral", unlisted: "warning" } as const;

type Props = {
  notes: AdminNoteRow[];
  /** How many posts the list's filters match in all (they may run over several pages). */
  total: number;
  filters: { status?: string; tag?: string; q: string };
  /** The list's address for each tag shown on a row (the other filters stay in it). */
  tagHrefs: Record<string, string>;
};

const box = "size-4 shrink-0 cursor-pointer rounded border-border accent-brand";

/**
 * The posts of one page of the list, each with a checkbox. Ticking some (or "select all") brings up actions for all of them at once:
 * export, stop sharing, delete. Shift-click ticks a whole range. The selection is dropped when the filters or the page change (the
 * parent gives this a new key then), and "select all N" reaches posts on the other pages too.
 */
export function PostList({ notes, total, filters, tagHrefs }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const [reaching, setReaching] = useState(false);
  const last = useRef<number | null>(null);
  const master = useRef<HTMLInputElement>(null);

  const pageIds = useMemo(() => notes.map((n) => n.id), [notes]);
  const chosen = useMemo(() => [...selected], [selected]);
  const count = selected.size;
  const onPage = pageIds.filter((id) => selected.has(id)).length;
  const allOnPage = pageIds.length > 0 && onPage === pageIds.length;
  const sharedChosen = notes.filter((n) => selected.has(n.id) && n.share_token).length;
  // posts chosen on other pages are not known here: whether they are shared is only found out by the action itself
  const offPage = count > onPage;
  const canReachMore = allOnPage && total > pageIds.length && count < Math.min(total, MAX_BULK);

  useEffect(() => {
    if (master.current) master.current.indeterminate = onPage > 0 && !allOnPage;
  }, [onPage, allOnPage]);

  useEffect(() => {
    if (count === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirmDelete && !(e.target instanceof HTMLElement && e.target.closest("input,textarea,select,dialog"))) setSelected(new Set());
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [count, confirmDelete]);

  function toggle(index: number, on: boolean, shift: boolean) {
    // the range is worked out now: the state update below runs later, when `last` already points at this row
    const anchor = shift ? last.current : null;
    const from = anchor === null ? index : Math.min(anchor, index);
    const to = anchor === null ? index : Math.max(anchor, index);
    const ids = pageIds.slice(from, to + 1);
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
    last.current = index;
  }

  function toggleAll(on: boolean) {
    setSelected(on ? new Set(pageIds) : new Set());
    last.current = null;
  }

  async function reachAll() {
    setReaching(true);
    const res = await findMatchingNoteIds(filters);
    setReaching(false);
    if (!res.ok) return toast(res.error, "danger");
    setSelected(new Set(res.ids));
    if (res.total > res.ids.length) toast(`Selected the first ${res.ids.length} of ${res.total} posts: that is the most one action can take.`, "info");
  }

  function done(message: string) {
    toast(message, "success");
    setSelected(new Set());
    setConfirmDelete(false);
    router.refresh();
  }

  function remove() {
    startTransition(async () => {
      const res = await deleteNotes(chosen);
      if (!res.ok) {
        setConfirmDelete(false);
        return toast(res.error, "danger");
      }
      done(`Deleted ${res.count} ${res.count === 1 ? "post" : "posts"}.`);
    });
  }

  function stopSharing() {
    startTransition(async () => {
      const res = await makeNotesPrivate(chosen);
      if (!res.ok) return toast(res.error, "danger");
      done(res.count === 0 ? "None of them was shared." : `Stopped sharing ${res.count} ${res.count === 1 ? "post" : "posts"}.`);
    });
  }

  return (
    <div className="space-y-2">
      <div className={cn("sticky top-0 z-10 flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-2 text-meta", count > 0 ? "border-brand bg-surface shadow-sm" : "border-border bg-surface-2/50")}>
        <label className="flex cursor-pointer items-center gap-3 font-medium text-fg">
          <input ref={master} type="checkbox" checked={allOnPage} onChange={(e) => toggleAll(e.target.checked)} className={box} aria-label="Select all posts on this page" />
          {count > 0 ? <span className="tabular-nums">{count} selected</span> : <span className="text-fg-muted">Select all on this page</span>}
        </label>
        {canReachMore && (
          <Button type="button" variant="ghost" size="sm" onClick={() => void reachAll()} disabled={reaching}>
            {reaching ? "Selecting…" : `Select all ${Math.min(total, MAX_BULK).toLocaleString("en-US")}${total > MAX_BULK ? ` of ${total.toLocaleString("en-US")}` : " matching"}`}
          </Button>
        )}
        {count > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {/* a form post: the browser downloads the .zip by itself */}
            <form method="post" action="/admin/export">
              <input type="hidden" name="ids" value={chosen.join(",")} />
              <button type="submit" className={buttonClass({ variant: "secondary", size: "sm" })}>
                <IconDownload className="size-4" /> Export (.zip)
              </button>
            </form>
            {(sharedChosen > 0 || offPage) && (
              <Button type="button" variant="secondary" size="sm" onClick={stopSharing} disabled={pending}>
                Stop sharing{offPage || count === sharedChosen ? "" : ` (${sharedChosen})`}
              </Button>
            )}
            <Button type="button" variant="danger" size="sm" onClick={() => setConfirmDelete(true)} disabled={pending}>
              <IconTrash className="size-4" /> Delete
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        )}
      </div>

      <ul className="divide-y divide-border rounded-xl border border-border">
        {notes.map((n, index) => {
          const passage = parseSnippet(n.snippet);
          const on = selected.has(n.id);
          return (
            <li key={n.id} className={cn("flex items-start gap-3 p-4 sm:items-center sm:gap-4", on && "bg-surface-2")}>
              <input
                type="checkbox"
                checked={on}
                onChange={(e) => toggle(index, e.target.checked, (e.nativeEvent as MouseEvent).shiftKey === true)}
                aria-label={`Select ${n.title}`}
                className={cn(box, "mt-1.5 sm:mt-0")}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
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
                    <Link key={t} href={tagHrefs[t] ?? "/admin"} className="hover:text-fg hover:underline" title={`Posts tagged ${t}`}>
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
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} label="Delete posts">
        <div className="space-y-4 p-6">
          <h2 className="text-card font-semibold">Delete {count} {count === 1 ? "post" : "posts"}?</h2>
          <p className="text-meta text-fg-muted">
            {count === 1 ? "It" : "They"} will be permanently deleted, with {count === 1 ? "its" : "their"} history, highlights and reminders, and cannot be recovered. Shared links stop working.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} disabled={pending}>
              {pending ? "Deleting…" : `Delete ${count} ${count === 1 ? "post" : "posts"}`}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
