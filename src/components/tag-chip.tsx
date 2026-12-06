import { cn } from "@/lib/cn";
import { TINT_BG, tintForTag } from "@/lib/tint";

/** A tag, tinted by its name. Only a label: there are no public tag pages any more. */
export function TagChip({ tag, count, className }: { tag: string; count?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label font-medium text-fg", TINT_BG[tintForTag(tag)], className)}>
      #{tag}
      {count !== undefined && <span className="text-fg-muted">{count}</span>}
    </span>
  );
}
