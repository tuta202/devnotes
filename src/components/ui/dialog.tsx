"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

type Variant = "center" | "bottom" | "left" | "wide";

const variants: Record<Variant, string> = {
  center: "m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl animate-slide-up",
  wide: "m-auto w-[calc(100%-1rem)] max-w-5xl rounded-xl animate-slide-up",
  bottom: "fixed inset-x-0 bottom-0 top-auto m-0 max-h-[88dvh] w-full max-w-none rounded-t-2xl animate-slide-up",
  left: "fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] rounded-none border-y-0 border-l-0 animate-slide-left",
};

/**
 * Modal built on the native <dialog>: focus trap, Esc to close and inert background come from the browser.
 * `guard`: closing needs a confirmation (see close-guard.tsx). Esc is then not left to the browser, which would close the element
 * before the question can be asked; `onClose` is called instead and the parent decides.
 */
export function Dialog({
  open, onClose, label, variant = "center", guard = false, children,
}: { open: boolean; onClose: () => void; label: string; variant?: Variant; guard?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        if (!guard) return;
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (!open) return; // closed by the parent: it already knows
        // The browser closed it anyway (it lets a second Esc through): put it back if a confirmation is still needed.
        if (guard) ref.current?.showModal();
        onClose();
      }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn("overflow-y-auto border border-border bg-surface p-0 text-fg shadow-xl", variants[variant])}
    >
      {open && children}
    </dialog>
  );
}
