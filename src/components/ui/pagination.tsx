import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { pageWindow } from "@/lib/paging";

/**
 * Previous / Next and the page numbers around the current one (first and last always), with "Page X of Y".
 * Plain links (no client code), so pages stay server components and the browser's back button walks through them.
 * Renders nothing when there is only one page.
 */
export function Pagination({ page, pages, total, unit, label, href }: { page: number; pages: number; total: number; /** what is counted, plural ("posts"); without it the count reads "N in total" */ unit?: string; label: string; href: (page: number) => string }) {
  if (pages <= 1) return null;
  const step = buttonClass({ variant: "secondary", size: "sm" });
  const number = "min-w-8 !px-2 tabular-nums";
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-meta text-fg-muted" aria-live="polite">
        Page {page} of {pages} <span aria-hidden>·</span> <span className="tabular-nums">{total.toLocaleString("en-US")}</span> {unit ?? "in total"}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {page > 1 ? (
          <Link href={href(page - 1)} rel="prev" className={step}>Previous</Link>
        ) : (
          <span aria-disabled="true" className={step}>Previous</span>
        )}
        {pageWindow(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap-${i}`} aria-hidden className="px-1 text-meta text-fg-muted">…</span>
          ) : n === page ? (
            <span key={n} aria-current="page" aria-label={`Page ${n}, current page`} className={cn(buttonClass({ size: "sm" }), number)}>{n}</span>
          ) : (
            <Link key={n} href={href(n)} aria-label={`Page ${n}`} className={cn(buttonClass({ variant: "ghost", size: "sm" }), number)}>{n}</Link>
          ),
        )}
        {page < pages ? (
          <Link href={href(page + 1)} rel="next" className={step}>Next</Link>
        ) : (
          <span aria-disabled="true" className={step}>Next</span>
        )}
      </div>
    </nav>
  );
}
