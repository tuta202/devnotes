"use client";

import { cn } from "@/lib/cn";
import { useAiLeft } from "@/lib/ai-left";

/** Said once, the same way everywhere: the allowance counts per day, and the day turns at midnight in Vietnam. */
const RESET = "They come back at midnight (Vietnam time).";

/**
 * How many AI uses are left today. Nothing for the owner of the site (no limit). It turns to a warning at the last use and when none is left,
 * in words and not only in colour. `limit` is the daily allowance, when the page knows it.
 */
export function AiLeft({
  left,
  limit,
  className,
}: {
  left: number | null;
  limit?: number | null;
  className?: string;
}) {
  const now = useAiLeft(left);
  if (now === null) return null;
  const of = limit ? ` of ${limit}` : "";
  const low = now <= 1;
  const text =
    now === 0
      ? `No AI uses left today${limit ? ` (all ${limit} used)` : ""}. ${RESET}`
      : now === 1
        ? `1${of} AI use left today. ${RESET}`
        : `${now}${of} AI uses left today.`;
  return (
    <p
      role="status"
      aria-live="polite"
      data-ai-left={now}
      className={cn(
        "text-label",
        low ? "font-medium text-warning-fg" : "text-fg-muted",
        className,
      )}
    >
      {text}
    </p>
  );
}
