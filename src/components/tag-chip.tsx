import Link from "next/link";
import { cn } from "@/lib/cn";
import { TINT_BG, tintForTag } from "@/lib/tint";

/** A tag, tinted by its name. With `href` it is a link (the list of your posts with that tag); without, only a label. */
export function TagChip({ tag, count, href, className }: { tag: string; count?: number; href?: string; className?: string }) {
  const cls = cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label font-medium text-fg", TINT_BG[tintForTag(tag)], href && "min-h-6 transition-opacity hover:opacity-80", className);
  const body = (
    <>
      #{tag}
      {count !== undefined && <span className="text-fg-muted">{count}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={cls} title={`Posts tagged ${tag}`}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}
