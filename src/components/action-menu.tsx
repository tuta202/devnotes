"use client";

import { useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { useMenu } from "@/components/use-menu";
import { cn } from "@/lib/cn";
import { keepOnScreen } from "@/lib/keep-on-screen";

export const menuItem =
  "flex min-h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-left text-meta font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-50";

export function IconMore({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden className={className}>
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}

/**
 * A button that opens a short list of actions. The list stays in the page while closed (only hidden): a link that
 * took itself out of the document in its own click handler would not be followed.
 */
export function ActionMenu({
  label,
  trigger,
  className = "sm:relative",
  panelClassName = "right-4 sm:right-0",
  children,
}: {
  /** Name of the menu and of its button. */
  label: string;
  trigger: React.ReactNode;
  /** Where the menu is positioned from. By default, on a phone, from the bar around it, so it cannot leave the screen. */
  className?: string;
  panelClassName?: string;
  /** `run(action)` is the click handler of an item: it closes the menu, then does the action. */
  children: (run: (action?: () => void) => () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useMenu(open, () => setOpen(false), root);

  const run = (action?: () => void) => () => {
    // Focus goes back to the button first: a dialog opened by the action returns the focus there when it closes.
    button.current?.focus();
    setOpen(false);
    action?.();
  };

  return (
    <div ref={root} className={className}>
      <button ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} className={buttonClass({ variant: "secondary", size: "sm" })}>
        {trigger}
      </button>
      <div ref={open ? keepOnScreen : undefined} role="menu" aria-label={label} hidden={!open} className={cn("absolute top-full z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-1 shadow-lg", panelClassName)}>
        {children(run)}
      </div>
    </div>
  );
}
