"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Closing a dialog by accident (Esc, a click outside, the Close button) while something is still being worked on would throw the work
 * away. While `working` is true, a request to close asks first; the dialog stays open meanwhile. `leave` is the confirmed close.
 */
export function useCloseGuard(working: boolean, onClose: () => void) {
  const [asked, setAsked] = useState(false);
  if (asked && !working) setAsked(false); // the work ended by itself: nothing to ask about any more (and the next run starts clean)
  return {
    working,
    asking: asked && working,
    requestClose: () => {
      if (working) setAsked(true);
      else onClose();
    },
    stay: () => setAsked(false),
    leave: () => {
      setAsked(false);
      onClose();
    },
  };
}

export type CloseGuard = ReturnType<typeof useCloseGuard>;

/** The question shown inside the dialog while a close is being confirmed. Renders nothing otherwise. */
export function CloseWarning({ guard, children }: { guard: CloseGuard; children: React.ReactNode }) {
  if (!guard.asking) return null;
  return (
    <div role="alertdialog" aria-label="Close while working?" className="space-y-2 rounded-lg bg-warning-subtle px-3 py-3 text-meta text-warning-fg">
      <p className="font-medium">{children}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" autoFocus onClick={guard.stay}>
          Keep waiting
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={guard.leave}>
          Close anyway
        </Button>
      </div>
    </div>
  );
}
