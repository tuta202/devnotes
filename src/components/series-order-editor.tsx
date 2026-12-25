"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { moveNotesToSeries, removeNotesFromSeries, saveSeriesOrder } from "@/app/admin/(shell)/series/actions";
import { SeriesDialog } from "@/components/admin/series-dialog";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReadMark, titleTone } from "@/components/read-mark";
import { IconChevronDown } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { STATUS_LABEL } from "@/lib/note-schema";
import { moveItem, sameOrder, type SeriesPost } from "@/lib/series-order";
import { formatDate } from "@/lib/text";

const TONE = { private: "neutral", unlisted: "warning" } as const;

/** Six dots: the handle to grab a post by. Drawn here, not in the shared icon file, which is kept identical in both repositories. */
function Grip({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden className={className}>
      {[7, 12, 17].flatMap((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" />))}
    </svg>
  );
}

type Props = { slug: string; posts: SeriesPost[]; otherTitles: string[] };

/** Nothing is written until "Save order", which sends the whole list in one request. The up / down buttons work from the keyboard and on a phone, where dragging is awkward. */
export function SeriesOrderEditor({ slug, posts, otherTitles }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [saved, setSaved] = useState(posts);
  const [items, setItems] = useState(posts);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [seriesOpen, setSeriesOpen] = useState(false);
  const [changing, startChanging] = useTransition();
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const master = useRef<HTMLInputElement>(null);
  const focusAfterMove = useRef<string | null>(null);

  const dirty = !sameOrder(items, saved);
  // in the order they have on the page, which is the order they will have in the other series
  const chosen = useMemo(() => items.filter((p) => selected.has(p.id)).map((p) => p.id), [items, selected]);
  const allChosen = items.length > 0 && chosen.length === items.length;

  useEffect(() => {
    if (master.current) master.current.indeterminate = chosen.length > 0 && !allChosen;
  }, [chosen.length, allChosen]);

  // Moving a row re-inserts it in the list, which can drop keyboard focus: put it back on the button that was used.
  useEffect(() => {
    const id = focusAfterMove.current;
    if (id) {
      focusAfterMove.current = null;
      buttons.current.get(id)?.focus();
    }
  }, [items]);

  useLeaveWarning(dirty, "The new order is not saved. Leave this page and lose it?");

  const move = (from: number, to: number, focusKey?: string) => {
    if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return;
    setItems(moveItem(items, from, to));
    setAnnouncement(`Moved “${items[from].title}” to place ${to + 1} of ${items.length}.`);
    if (focusKey) focusAfterMove.current = focusKey;
    setError(null);
  };

  const endDrag = () => {
    setDragId(null);
    setOverId(null);
  };

  // The page is refreshed after a change, which would drop an order that is not saved yet: so saving comes first.
  const afterChange = (message: string, count: number) => {
    toast(message, "success");
    setSelected(new Set());
    setSeriesOpen(false);
    // a series with no post left is gone: go back to the list
    if (count >= items.length) router.push("/admin/series");
    else router.refresh();
  };

  const moveChosen = (name: string) =>
    startChanging(async () => {
      const res = await moveNotesToSeries(chosen, name, "given");
      if (!res.ok) return toast(res.error, "danger");
      if (res.count === 0) return toast(`They are already in “${res.title}”.`, "info");
      afterChange(`Moved ${res.count} ${res.count === 1 ? "post" : "posts"} to “${res.title}”.`, res.count);
    });

  const removeChosen = () =>
    startChanging(async () => {
      const res = await removeNotesFromSeries(chosen);
      if (!res.ok) return toast(res.error, "danger");
      afterChange(`Removed ${res.count} ${res.count === 1 ? "post" : "posts"} from the series.`, res.count);
    });

  const save = () => {
    setError(null);
    startSaving(async () => {
      const result = await saveSeriesOrder(slug, items.map((p) => p.id));
      if (result.ok) {
        setSaved(items);
        toast("Order saved.", "success");
      } else {
        setError(result.error);
      }
    });
  };

  return (
    <div className="space-y-4">
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

      <div className={cn("flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-1.5 text-meta", chosen.length > 0 ? "border-brand bg-surface shadow-sm" : "border-border bg-surface-2/50")}>
        <label className="flex cursor-pointer items-center gap-3 font-medium text-fg">
          <input
            ref={master}
            type="checkbox"
            checked={allChosen}
            onChange={(e) => setSelected(e.target.checked ? new Set(items.map((p) => p.id)) : new Set())}
            className="size-4 shrink-0 cursor-pointer rounded border-border accent-brand"
            aria-label="Select all posts of the series"
          />
          {chosen.length > 0 ? <span className="tabular-nums">{chosen.length} selected</span> : <span className="text-fg-muted">Select all</span>}
        </label>
        {chosen.length === 0 && <span className="ml-auto hidden text-fg-subtle sm:block">Drag a row, or use its arrows, then save.</span>}
        {chosen.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {dirty && <span className="text-fg-muted">Save the order first.</span>}
            <Button type="button" variant="secondary" size="sm" onClick={() => setSeriesOpen(true)} disabled={dirty || changing}>
              Move to series…
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={removeChosen} disabled={dirty || changing}>
              Remove from series
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        )}
      </div>

      <SeriesDialog key={seriesOpen ? "open" : "closed"} open={seriesOpen} onClose={() => setSeriesOpen(false)} count={chosen.length} titles={otherTitles} pending={changing} onMove={moveChosen} onRemove={removeChosen} />

      <ol className="space-y-2" aria-label="Posts of the series, in order">
        {items.map((post, i) => {
          const dragging = dragId === post.id;
          const target = overId === post.id && dragId !== null && dragId !== post.id;
          return (
            <li
              key={post.id}
              draggable={!saving}
              onDragStart={(e) => {
                setDragId(post.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", post.id);
              }}
              onDragOver={(e) => {
                if (dragId === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overId !== post.id) setOverId(post.id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = items.findIndex((p) => p.id === dragId);
                if (from >= 0 && from !== i) move(from, i);
                endDrag();
              }}
              onDragEnd={endDrag}
              className={cn(
                "flex items-center gap-2 rounded-xl border bg-surface p-3 transition-[border-color,box-shadow,opacity] duration-150 sm:gap-3",
                dragging && "opacity-40",
                target ? "border-brand shadow-md" : "border-border",
              )}
            >
              <input
                type="checkbox"
                checked={selected.has(post.id)}
                onChange={(e) =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(post.id);
                    else next.delete(post.id);
                    return next;
                  })
                }
                aria-label={`Select ${post.title}`}
                className="size-4 shrink-0 cursor-pointer rounded border-border accent-brand"
              />
              <span className="hidden cursor-grab text-fg-subtle active:cursor-grabbing sm:block" aria-hidden title="Drag to move">
                <Grip />
              </span>
              <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row sm:gap-3">
                <span className="w-6 shrink-0 text-center text-meta font-semibold tabular-nums text-fg-muted sm:text-right" aria-hidden>{i + 1}</span>
                <ReadMark read={post.read} />
              </div>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/${post.id}`} draggable={false} className={cn("line-clamp-3 break-words hover:underline sm:line-clamp-1", titleTone(post.read))}>
                  {post.title}
                </Link>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-label text-fg-muted">
                  <Badge tone={TONE[post.status]}>{STATUS_LABEL[post.status]}</Badge>
                  <span className="hidden sm:inline">Edited {formatDate(post.updated_at)}</span>
                </p>
              </div>

              <div className="flex shrink-0 flex-col sm:flex-row sm:items-center sm:gap-1">
                <Button
                  variant="ghost" size="sm" disabled={i === 0 || saving}
                  ref={(el: HTMLButtonElement | null) => { if (el) buttons.current.set(`${post.id}:up`, el); else buttons.current.delete(`${post.id}:up`); }}
                  onClick={() => move(i, i - 1, `${post.id}:${i - 1 === 0 ? "down" : "up"}`)}
                  aria-label={`Move “${post.title}” up`}
                >
                  <IconChevronDown className="size-4 rotate-180" />
                </Button>
                <Button
                  variant="ghost" size="sm" disabled={i === items.length - 1 || saving}
                  ref={(el: HTMLButtonElement | null) => { if (el) buttons.current.set(`${post.id}:down`, el); else buttons.current.delete(`${post.id}:down`); }}
                  onClick={() => move(i, i + 1, `${post.id}:${i + 1 === items.length - 1 ? "up" : "down"}`)}
                  aria-label={`Move “${post.title}” down`}
                >
                  <IconChevronDown className="size-4" />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>

      {error && <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">{error}</p>}

      {/* on a phone it covers two posts, so it floats only while there is something to save */}
      <div className={cn("bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/95 p-3 shadow-lg backdrop-blur", dirty ? "sticky" : "sm:sticky")}>
        <p className="text-meta text-fg-muted" aria-live="polite">{dirty ? "You have unsaved changes." : "The order is saved."}</p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => { setItems(saved); setError(null); }} disabled={!dirty || saving}>Reset</Button>
          <Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save order"}</Button>
        </div>
      </div>
    </div>
  );
}
