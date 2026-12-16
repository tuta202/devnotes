import { IconCheck } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { readProgress } from "@/lib/read-filter";

/**
 * Whether a post has been read, in one shape for every list. It is a mark in a column of its own, in front of the title, so the eye can
 * run down the list and the answer is always in the same place: a solid dot for a post still to read, a tick in a circle for a post
 * already read. The two differ in shape as well as in colour. The words are for a screen reader.
 */
export function ReadMark({ read, className }: { read?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex size-5 shrink-0 items-center justify-center", className)}>
      {read ? (
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-success-subtle text-success-fg">
          <IconCheck className="size-3" />
        </span>
      ) : (
        <span aria-hidden className="size-2.5 rounded-full bg-brand" />
      )}
      <span className="sr-only">{read ? "Read" : "Not read yet"}</span>
    </span>
  );
}

/** The title of a post in a list: still to read stands out, already read steps back (the way a mailbox treats mail). */
export function titleTone(read?: boolean): string {
  return read ? "font-normal text-fg-muted" : "font-semibold text-fg";
}

/** "12 of 40 read" with a thin bar. The bar is for the eye; the figures say the same. */
export function ReadProgress({ read, total, className }: { read: number; total: number; className?: string }) {
  const { percent, label } = readProgress(read, total);
  return (
    <div className={cn("flex items-center gap-2 text-label text-fg-muted", className)}>
      <span role="progressbar" aria-label="Posts read" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={label} className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-surface-2">
        <span className="block h-full rounded-full bg-success-fg" style={{ width: `${percent}%` }} />
      </span>
      <span className="tabular-nums">{label}</span>
    </div>
  );
}
