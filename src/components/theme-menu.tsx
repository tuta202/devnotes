"use client";

import { useEffect, useRef, useState } from "react";
import { IconCheck, IconMonitor, IconMoon, IconSun } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { setThemeMode, useThemeMode, type ThemeMode } from "@/lib/theme";

const OPTIONS: { mode: ThemeMode; label: string; icon: React.ReactNode }[] = [
  { mode: "light", label: "Light", icon: <IconSun className="size-4" /> },
  { mode: "dark", label: "Dark", icon: <IconMoon className="size-4" /> },
  { mode: "system", label: "System", icon: <IconMonitor className="size-4" /> },
];

/** A small button that opens a Light / Dark / System menu. */
/** `placement="rail"` opens the menu to the right of a button on the left-hand rail. */
export function ThemeMenu({ className, placement = "below" }: { className?: string; placement?: "below" | "rail" }) {
  const mode = useThemeMode();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = OPTIONS.find((o) => o.mode === mode) ?? OPTIONS[2];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Theme: ${current.label}`}
        title={`Theme: ${current.label}`}
        className="flex size-10 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
      >
        {mode === "dark" ? <IconMoon className="size-5" /> : mode === "light" ? <IconSun className="size-5" /> : <IconMonitor className="size-5" />}
      </button>
      {open && (
        <div role="menu" aria-label="Theme" className={cn("absolute z-50 w-40 rounded-xl border border-border bg-surface p-1 shadow-lg", placement === "rail" ? "left-full top-0 ml-3" : "right-0 top-full mt-2")}>
          {OPTIONS.map((o) => (
            <button
              key={o.mode}
              type="button"
              role="menuitemradio"
              aria-checked={mode === o.mode}
              onClick={() => {
                setThemeMode(o.mode);
                setOpen(false);
              }}
              className={cn(
                "flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-meta font-medium transition-colors hover:bg-surface-2",
                mode === o.mode ? "text-fg" : "text-fg-muted",
              )}
            >
              {o.icon}
              <span className="flex-1 text-left">{o.label}</span>
              {mode === o.mode && <IconCheck className="size-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
