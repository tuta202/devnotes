"use client";

import { cn } from "@/lib/cn";
import { TEXT_SCALES, stepTextScale } from "@/lib/text-size";
import { setTextScale, useTextScale } from "@/lib/use-text-size";

/** A− / A+ for the size of the article text. The choice is kept on this device and used for every article. */
export function TextSizeControl({ className }: { className?: string }) {
  const scale = useTextScale();
  const btn =
    "flex h-full w-8 items-center justify-center font-semibold text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-35";
  return (
    <div role="group" aria-label="Text size" className={cn("flex h-8 items-stretch overflow-hidden rounded-lg border border-border bg-surface", className)}>
      <button
        type="button"
        onClick={() => setTextScale(stepTextScale(scale, -1))}
        disabled={scale <= TEXT_SCALES[0]}
        aria-label="Smaller text"
        className={cn(btn, "text-label")}
      >
        A<span aria-hidden>−</span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">{`Text size ${Math.round(scale * 100)} percent`}</span>
      <button
        type="button"
        onClick={() => setTextScale(stepTextScale(scale, 1))}
        disabled={scale >= TEXT_SCALES[TEXT_SCALES.length - 1]}
        aria-label="Larger text"
        className={cn(btn, "text-body")}
      >
        A<span aria-hidden>+</span>
      </button>
    </div>
  );
}
