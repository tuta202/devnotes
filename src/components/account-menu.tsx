"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { IconSignOut } from "@/components/ui/icons";
import { useMenu } from "@/components/use-menu";

/** Round avatar (first letter of the email) in the top bar; opens a small menu with the email and Sign out. */
export function AccountMenu({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const initial = (email.trim().slice(0, 1) || "A").toUpperCase();

  useMenu(open, () => setOpen(false), root);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        title={email}
        className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-meta font-semibold text-fg transition-colors hover:bg-border-subtle"
      >
        {initial}
      </button>
      {open && (
        <div role="menu" aria-label="Account" className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-border bg-surface p-1 shadow-lg">
          <p className="truncate px-2.5 py-2 text-label text-fg-muted">{email}</p>
          <Link role="menuitem" href="/admin/account" onClick={() => setOpen(false)} className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-meta font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg">
            Change password
          </Link>
          <form action="/auth/signout" method="post">
            <button role="menuitem" className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-meta font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg">
              <IconSignOut className="size-4" />
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
