"use client";

import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { extractOutline, outlineProblems, outlineStats, type OutlineItem } from "@/lib/outline";

function Column({ title, items }: { title: string; items: OutlineItem[] }) {
  const stats = useMemo(() => outlineStats(items), [items]);
  const problems = outlineProblems(stats);
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="flex flex-wrap items-baseline gap-x-2 text-meta">
        <span className="font-semibold text-fg-muted">{title}</span>
        <span className="text-fg-muted">
          {stats.count} {stats.count === 1 ? "heading" : "headings"}
        </span>
        {stats.count > 0 && (
          <span className={cn("font-medium", problems.length > 0 ? "text-warning-fg" : "text-success-fg")}>{problems.length > 0 ? problems.join(" · ") : "levels in order"}</span>
        )}
      </p>
      {items.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface-2 p-3 text-meta text-fg-muted">No headings.</p>
      ) : (
        <ul className="max-h-[30dvh] space-y-0.5 overflow-auto rounded-lg border border-border bg-surface-2 p-3 text-meta">
          {items.map((it, i) => (
            // the indent follows the REAL level, so a skipped level shows as a gap
            <li key={i} style={{ paddingLeft: `${(it.level - 1) * 1.25}rem` }} className="flex min-w-0 items-baseline gap-2">
              <span aria-label={`level ${it.level}`} className={cn("shrink-0 font-mono text-label", it.skips || it.level === 1 ? "text-warning-fg" : "text-fg-subtle")}>
                {"#".repeat(it.level)}
              </span>
              <span className="min-w-0 break-words text-fg">{it.text}</span>
              {it.skips && <span className="shrink-0 rounded bg-warning-subtle px-1 text-label font-medium text-warning-fg">skips a level</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The headings of the original note next to those of the restructured one, every level shown as written (indented by level) with the
 * ones that skip a level or use a single "#" marked. A raw note's headings are often at the wrong level, and the contents list of a post
 * (which shows only "##" and "###") hides exactly that: this is where to see it was put right.
 */
export function OutlineCompare({ before, after, labels = ["Original", "Restructured"] }: { before: string; after: string; labels?: [string, string] }) {
  const a = useMemo(() => extractOutline(before), [before]);
  const b = useMemo(() => extractOutline(after), [after]);
  if (a.length === 0 && b.length === 0) return null;
  return (
    <section aria-label="Headings, before and after" className="space-y-1.5">
      <h3 className="text-meta font-semibold text-fg-muted">Headings</h3>
      <div className="grid gap-4 lg:grid-cols-2">
        <Column title={labels[0]} items={a} />
        <Column title={labels[1]} items={b} />
      </div>
    </section>
  );
}
