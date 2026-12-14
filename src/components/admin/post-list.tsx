"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ActionMenu, IconMore, menuItem } from "@/components/action-menu";
import { moveNotesToSeries, removeNotesFromSeries } from "@/app/admin/(shell)/series/actions";
import { SeriesDialog } from "@/components/admin/series-dialog";
import { bookmarkNotes, changeNoteTags, deleteNotes, findMatchingNoteIds, makeNotesPrivate, setNotesReview, type BulkResult } from "@/app/admin/bulk-actions";
import { BookmarkButton } from "@/components/bookmark-button";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconBookmark, IconCheck, IconChevronDown, IconClock, IconGrid, IconDownload, IconEdit, IconExternal, IconEye, IconTag, IconTrash } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useMenu } from "@/components/use-menu";
import { cn } from "@/lib/cn";
import { MAX_BULK } from "@/lib/bulk";
import { keepOnScreen } from "@/lib/keep-on-screen";
import { MAX_TAGS } from "@/lib/text";
import { STATUS_LABEL } from "@/lib/note-schema";
import { parseSnippet } from "@/lib/snippet";
import { formatDate } from "@/lib/text";
import type { ListedNote } from "@/lib/notes";

const TONE = { private: "neutral", unlisted: "warning" } as const;

type Props = {
  notes: ListedNote[];
  /** How many posts the list's filters match in all (they may run over several pages). */
  total: number;
  filters: { status?: string; tag?: string; q: string; bookmarked?: boolean };
  tagHrefs: Record<string, string>;
  seriesTitles: string[];
};

const box = "size-5 shrink-0 cursor-pointer rounded border-border accent-brand pointer-coarse:size-6";

/** The selection is dropped when the filters or the page change (the parent gives a new key), and "select all N" reaches posts on other pages too. */
export function PostList({ notes, total, filters, tagHrefs, seriesTitles }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [seriesOpen, setSeriesOpen] = useState(false);
  const [tagText, setTagText] = useState("");
  const [remindOpen, setRemindOpen] = useState(false);
  const remindRoot = useRef<HTMLDivElement>(null);
  const [bookmarkOpen, setBookmarkOpen] = useState(false);
  const bookmarkRoot = useRef<HTMLDivElement>(null);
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
      if (e.key === "Escape" && !confirmDelete && !remindOpen && !bookmarkOpen && !(e.target instanceof HTMLElement && e.target.closest("input,textarea,select,dialog"))) setSelected(new Set());
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [count, confirmDelete, remindOpen, bookmarkOpen]);

  useMenu(remindOpen, () => setRemindOpen(false), remindRoot);
  useMenu(bookmarkOpen, () => setBookmarkOpen(false), bookmarkRoot);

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
    setTagsOpen(false);
    setSeriesOpen(false);
    setTagText("");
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

  const plural = (n: number) => `${n} ${n === 1 ? "post" : "posts"}`;
  const skippedNote = (res: Extract<BulkResult, { ok: true }>, why: (n: number) => string) => (res.skipped > 0 ? ` ${plural(res.skipped)} ${why(res.skipped)}.` : "");

  function remind(enabled: boolean) {
    setRemindOpen(false);
    startTransition(async () => {
      const res = await setNotesReview(chosen, enabled);
      if (!res.ok) return toast(res.error, "danger");
      done(enabled ? `Reminders on for ${plural(res.count)}.${skippedNote(res, (n) => (n === 1 ? "already had one" : "already had them"))}` : `Reminders turned off for ${plural(res.count)}.${skippedNote(res, () => "had none")}`);
    });
  }

  function bookmark(on: boolean) {
    setBookmarkOpen(false);
    startTransition(async () => {
      const res = await bookmarkNotes(chosen, on);
      if (!res.ok) return toast(res.error, "danger");
      done(on ? `Bookmarked ${plural(res.count)}.${skippedNote(res, (n) => (n === 1 ? "was already bookmarked" : "were already bookmarked"))}` : `Removed the bookmark from ${plural(res.count)}.${skippedNote(res, (n) => (n === 1 ? "was not bookmarked" : "were not bookmarked"))}`);
    });
  }

  function changeTags(mode: "add" | "remove") {
    startTransition(async () => {
      const res = await changeNoteTags(chosen, tagText, mode);
      if (!res.ok) return toast(res.error, "danger");
      done(`${mode === "add" ? "Tags added to" : "Tags removed from"} ${plural(res.count)}.${skippedNote(res, (n) => (mode === "add" ? `${n === 1 ? "was" : "were"} left as ${n === 1 ? "it was" : "they were"} (over ${MAX_TAGS} tags, or nothing to add)` : "did not have them"))}`);
    });
  }

  function addToSeries(name: string) {
    startTransition(async () => {
      // oldest first: that is the order a series is usually read in; the Series page can change it
      const res = await moveNotesToSeries(chosen, name, "oldest-first");
      if (!res.ok) return toast(res.error, "danger");
      done(res.count === 0 ? `Nothing to do: ${plural(res.skipped)} already in “${res.title}”.` : `Added ${plural(res.count)} to “${res.title}”.${skippedNote(res, () => "already in it")}`);
    });
  }

  function leaveSeries() {
    startTransition(async () => {
      const res = await removeNotesFromSeries(chosen);
      if (!res.ok) return toast(res.error, "danger");
      done(res.count === 0 ? "None of them was in a series." : `Removed ${plural(res.count)} from their series.${skippedNote(res, () => "were in none")}`);
    });
  }

  return (
    <div className="space-y-2">
      <div className={cn("sticky top-0 z-10 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-1.5 text-meta", count > 0 ? "border-brand bg-surface shadow-sm" : "border-border bg-surface-2/50")}>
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
            <Button type="button" variant="secondary" size="sm" onClick={() => setTagsOpen(true)} disabled={pending}>
              <IconTag className="size-4" /> Tags
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setSeriesOpen(true)} disabled={pending}>
              <IconGrid className="size-4" /> Series
            </Button>
            <div ref={bookmarkRoot} className="relative">
              <Button type="button" variant="secondary" size="sm" onClick={() => setBookmarkOpen((o) => !o)} disabled={pending} aria-haspopup="menu" aria-expanded={bookmarkOpen}>
                <IconBookmark className="size-4" /> Bookmarks <IconChevronDown className="size-4" />
              </Button>
              {bookmarkOpen && (
                <div ref={keepOnScreen} role="menu" aria-label="Bookmarks" className="absolute right-0 top-full z-20 mt-2 w-56 rounded-xl border border-border bg-surface p-1 shadow-lg">
                  <button type="button" role="menuitem" onClick={() => bookmark(true)} className="flex h-10 w-full items-center justify-start whitespace-nowrap rounded-lg px-2.5 text-left text-meta font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                    Bookmark them
                  </button>
                  <button type="button" role="menuitem" onClick={() => bookmark(false)} className="flex h-10 w-full items-center justify-start whitespace-nowrap rounded-lg px-2.5 text-left text-meta font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                    Remove bookmarks
                  </button>
                </div>
              )}
            </div>
            <div ref={remindRoot} className="relative">
              <Button type="button" variant="secondary" size="sm" onClick={() => setRemindOpen((o) => !o)} disabled={pending} aria-haspopup="menu" aria-expanded={remindOpen}>
                <IconClock className="size-4" /> Reminders <IconChevronDown className="size-4" />
              </Button>
              {remindOpen && (
                <div ref={keepOnScreen} role="menu" aria-label="Reminders" className="absolute right-0 top-full z-20 mt-2 w-64 rounded-xl border border-border bg-surface p-1 shadow-lg">
                  <button type="button" role="menuitem" onClick={() => remind(true)} className="flex h-10 w-full items-center justify-start whitespace-nowrap rounded-lg px-2.5 text-left text-meta font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                    Remind me to read them again
                  </button>
                  <button type="button" role="menuitem" onClick={() => remind(false)} className="flex h-10 w-full items-center justify-start whitespace-nowrap rounded-lg px-2.5 text-left text-meta font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                    Turn reminders off
                  </button>
                </div>
              )}
            </div>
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
            <li key={n.id} className={cn("flex items-start gap-3 p-3 sm:items-center sm:gap-4 sm:p-4", on && "bg-surface-2")}>
              <input
                type="checkbox"
                checked={on}
                onChange={(e) => toggle(index, e.target.checked, (e.nativeEvent as MouseEvent).shiftKey === true)}
                aria-label={`Select ${n.title}`}
                className={cn(box, "mt-1 sm:mt-0")}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <Link href={`/admin/${n.id}`} className="line-clamp-2 break-words text-card font-semibold text-fg hover:underline">
                  {n.title}
                </Link>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-fg-muted">
                  {/* "Private" is the usual case: on a phone, where the line is short, only a shared post is marked. */}
                  <span className={n.status === "private" ? "hidden sm:inline-flex" : "inline-flex"}>
                    <Badge tone={TONE[n.status]}>{STATUS_LABEL[n.status]}</Badge>
                  </span>
                  <span>Edited {formatDate(n.updated_at)}</span>
                  {n.read && (
                    <span className="inline-flex items-center gap-1 text-success-fg">
                      <IconCheck className="size-3.5" /> Read
                    </span>
                  )}
                  {n.series_slug && (
                    <Link href={`/admin/series/${n.series_slug}`} className="inline-flex min-h-6 min-w-0 items-center truncate hover:text-fg hover:underline" title="Put the posts of this series in order">
                      Series: {n.series_title}{n.series_order !== null && <> · #{n.series_order}</>}
                    </Link>
                  )}
                  {n.tags.map((t) => (
                    <Link key={t} href={tagHrefs[t] ?? "/admin"} className="inline-flex min-h-6 items-center hover:text-fg hover:underline" title={`Posts tagged ${t}`}>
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
              <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row sm:gap-2">
                <BookmarkButton noteId={n.id} title={n.title} bookmarked={n.bookmarked_at !== null} />
                <div className="sm:hidden">
                  <ActionMenu label={`Actions for ${n.title}`} trigger={<IconMore />} className="relative" panelClassName="right-0">
                    {(run) => (
                      <>
                        <Link role="menuitem" href={`/admin/${n.id}/read`} target="_blank" rel="noopener noreferrer" className={menuItem} onClick={run()}>
                          <IconEye className="size-4" /> Read in a new tab
                        </Link>
                        <Link role="menuitem" href={`/admin/${n.id}`} className={menuItem} onClick={run()}>
                          <IconEdit className="size-4" /> Edit
                        </Link>
                        {n.share_token && (
                          <Link role="menuitem" href={`/p/${n.share_token}`} target="_blank" rel="noopener noreferrer" className={menuItem} onClick={run()}>
                            <IconExternal className="size-4" /> Open shared page
                          </Link>
                        )}
                      </>
                    )}
                  </ActionMenu>
                </div>
                <div className="hidden gap-2 sm:flex">
                  <Link href={`/admin/${n.id}/read`} target="_blank" rel="noopener noreferrer" title="Opens in a new tab" className={buttonClass({ variant: "secondary", size: "sm" })}>
                    <IconEye className="size-4" /> Read
                  </Link>
                  <Link href={`/admin/${n.id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                    <IconEdit className="size-4" /> Edit
                  </Link>
                  {n.share_token && (
                    <Link href={`/p/${n.share_token}`} target="_blank" rel="noopener noreferrer" aria-label={`Shared page of ${n.title}`} title="Open the shared page" className={buttonClass({ variant: "ghost", size: "sm" })}>
                      <IconExternal className="size-4" />
                    </Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={tagsOpen} onClose={() => setTagsOpen(false)} label="Change tags">
        <form method="post"
          className="space-y-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (tagText.trim() && !pending) changeTags("add");
          }}
        >
          <h2 className="text-card font-semibold">Tags for {plural(count)}</h2>
          <Input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="docker, linux, devops" spellCheck={false} autoFocus aria-label="Tags, separated by commas" />
          <p className="text-meta text-fg-muted">Separate tags with commas. A post keeps its other tags, and can have up to {MAX_TAGS}.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setTagsOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="secondary" onClick={() => changeTags("remove")} disabled={pending || !tagText.trim()}>
              Remove
            </Button>
            <Button type="submit" disabled={pending || !tagText.trim()}>
              {pending ? "Working…" : "Add"}
            </Button>
          </div>
        </form>
      </Dialog>

      <SeriesDialog key={seriesOpen ? "open" : "closed"} open={seriesOpen} onClose={() => setSeriesOpen(false)} count={count} titles={seriesTitles} pending={pending} onMove={addToSeries} onRemove={leaveSeries} />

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
