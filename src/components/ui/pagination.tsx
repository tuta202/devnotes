import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

/**
 * Previous / Next links with "Page X of Y". Plain links (no client code), so pages stay server components and the
 * browser's back button walks through them. Renders nothing when there is only one page.
 */
export function Pagination({ page, pages, total, unit, label, href }: { page: number; pages: number; total: number; /** what is counted, plural: "posts" */ unit: string; label: string; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-meta text-fg-muted" aria-live="polite">
        Page {page} of {pages} <span aria-hidden>·</span> <span className="tabular-nums">{total.toLocaleString("en-US")}</span> {unit}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} rel="prev" className={buttonClass({ variant: "secondary", size: "sm" })}>Previous</Link>
        ) : (
          <span aria-disabled="true" className={buttonClass({ variant: "secondary", size: "sm" })}>Previous</span>
        )}
        {page < pages ? (
          <Link href={href(page + 1)} rel="next" className={buttonClass({ variant: "secondary", size: "sm" })}>Next</Link>
        ) : (
          <span aria-disabled="true" className={buttonClass({ variant: "secondary", size: "sm" })}>Next</span>
        )}
      </div>
    </nav>
  );
}
