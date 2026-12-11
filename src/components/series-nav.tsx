import Link from "next/link";
import { IconArrowLeft, IconArrowRight, IconCheck } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { SeriesPost } from "@/lib/series-order";

/** A tick for a post the person has already read (the words are for a screen reader). */
function ReadTick() {
  return (
    <>
      <IconCheck className="size-3.5 shrink-0 text-success-fg" />
      <span className="sr-only">(read)</span>
    </>
  );
}

const step = "group flex min-w-0 flex-col gap-0.5 rounded-lg border border-border bg-surface p-3 transition-colors hover:bg-surface-2";

/** Only the owner sees it: the other posts have links of their own, which a visitor of one post must not learn. */
export function SeriesNav({ slug, title, posts, currentId }: { slug: string; title: string; posts: SeriesPost[]; currentId: string }) {
  const index = posts.findIndex((p) => p.id === currentId);
  if (index < 0) return null;
  const prev = posts[index - 1];
  const next = posts[index + 1];
  const href = (p: SeriesPost) => `/admin/${p.id}/read`;
  const readCount = posts.filter((p) => p.read).length;

  return (
    <nav id="series" aria-label="Series" data-focus-hide className="mt-10 space-y-3 border-t border-border pt-6 print:hidden">
      <p className="text-meta text-fg-muted">
        Part <span className="font-medium tabular-nums text-fg">{index + 1}</span> of <span className="tabular-nums">{posts.length}</span> in the series{" "}
        <Link href={`/admin/series/${slug}`} className="font-medium text-fg underline underline-offset-2" title="Put the posts of this series in order">
          {title}
        </Link>
      </p>

      {(prev || next) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {prev ? (
            <Link href={href(prev)} className={step}>
              <span className="flex items-center gap-1.5 text-label font-medium text-fg-muted">
                <IconArrowLeft className="size-4" /> Previous
              </span>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-medium text-fg group-hover:underline">{prev.title}</span>
                {prev.read && <ReadTick />}
              </span>
            </Link>
          ) : (
            <span className="max-sm:hidden" />
          )}
          {next && (
            <Link href={href(next)} className={cn(step, "sm:items-end sm:text-right")}>
              <span className="flex items-center gap-1.5 text-label font-medium text-fg-muted">
                Next <IconArrowRight className="size-4" />
              </span>
              <span className="flex w-full min-w-0 items-center gap-1.5 sm:justify-end">
                {next.read && <ReadTick />}
                <span className="truncate font-medium text-fg group-hover:underline">{next.title}</span>
              </span>
            </Link>
          )}
        </div>
      )}

      {posts.length > 2 && (
        <details className="rounded-lg bg-surface-2 px-3 py-2">
          <summary className="cursor-pointer py-1 text-meta font-medium text-fg">All {posts.length} posts of the series{readCount > 0 && <span className="font-normal text-fg-muted"> · {readCount} read</span>}</summary>
          <ol className="mt-2 space-y-0.5">
            {posts.map((p, i) => (
              <li key={p.id} className="flex items-baseline gap-2 text-meta">
                <span className="w-6 shrink-0 text-right tabular-nums text-fg-subtle">{i + 1}</span>
                {p.id === currentId ? (
                  <span aria-current="page" className="min-w-0 truncate font-semibold text-fg">
                    {p.title}
                  </span>
                ) : (
                  <Link href={href(p)} className="min-w-0 truncate text-fg-muted hover:text-fg hover:underline">
                    {p.title}
                  </Link>
                )}
                {p.read && p.id !== currentId && <ReadTick />}
              </li>
            ))}
          </ol>
        </details>
      )}
    </nav>
  );
}
