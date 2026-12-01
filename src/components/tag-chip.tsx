import Link from "next/link";
import { cn } from "@/lib/cn";
import { TINT_BG, tintForTag } from "@/lib/tint";

export function TagChip({ tag, count, className }: { tag: string; count?: number; className?: string }) {
  return (
    <Link
      href={`/tag/${encodeURIComponent(tag)}`}
      className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label font-medium text-fg transition-opacity hover:opacity-80", TINT_BG[tintForTag(tag)], className)}
    >
      #{tag}
      {count !== undefined && <span className="text-fg-muted">{count}</span>}
    </Link>
  );
}
