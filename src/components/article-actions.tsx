"use client";

import { cn } from "@/lib/cn";
import { IconFocus, IconFocusExit, IconPrinter } from "@/components/reading-icons";
import { toggleFocusMode, useFocusMode } from "@/lib/use-focus-mode";

/** Look shared by the one-click buttons of the article toolbar (save, focus, print): a 32 px square, outlined when switched on. */
export const actionButtonClass = (on = false, className?: string) =>
  cn(
    "flex size-8 items-center justify-center rounded-lg border bg-surface transition-colors hover:bg-surface-2 hover:text-fg",
    on ? "border-brand text-fg" : "border-border text-fg-muted",
    className,
  );

/** Focus mode: only the article stays on screen (F or Esc work too). */
export function FocusButton() {
  const on = useFocusMode();
  const label = on ? "Exit focus mode (Esc)" : "Focus mode (F)";
  return (
    <button type="button" onClick={toggleFocusMode} aria-pressed={on} aria-label="Focus mode" title={label} className={actionButtonClass(on)}>
      {on ? <IconFocusExit className="size-4" /> : <IconFocus className="size-4" />}
    </button>
  );
}

/** Opens the browser's print dialog (which also saves as PDF). Left out on phones, where printing is rare. */
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} aria-label="Print or save as PDF" title="Print / save as PDF" className={actionButtonClass(false, "max-sm:hidden")}>
      <IconPrinter className="size-4" />
    </button>
  );
}
