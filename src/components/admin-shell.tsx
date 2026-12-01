"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/components/logo-mark";
import { ThemeMenu } from "@/components/theme-menu";
import { ToastProvider } from "@/components/ui/toast";
import { IconExternal, IconNote, IconPlus, IconSignOut } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

function RailLink({ href, label, active, icon, external }: { href: string; label: string; active?: boolean; icon: React.ReactNode; external?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      {...(external ? { target: "_blank", rel: "noopener" } : {})}
      className={cn(
        "group relative flex size-11 items-center justify-center rounded-xl transition-colors duration-150",
        active ? "bg-sidebar-active text-white" : "text-sidebar-muted hover:bg-sidebar-hover hover:text-white",
      )}
    >
      {icon}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg bg-sidebar px-2.5 py-1.5 text-label font-medium text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 lg:block"
      >
        {label}
      </span>
    </Link>
  );
}

function SignOut() {
  return (
    <form action="/auth/signout" method="post">
      <button aria-label="Sign out" className="flex size-11 items-center justify-center rounded-xl text-sidebar-muted transition-colors duration-150 hover:bg-sidebar-hover hover:text-white">
        <IconSignOut className="size-5" />
      </button>
    </form>
  );
}

/** Dark navy rail on desktop, the same icons in a top bar on a phone: the look of cloud-cert-prep's shell. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const onList = pathname === "/admin";
  const onNew = pathname === "/admin/new";
  const links = (
    <>
      <RailLink href="/admin" label="Posts" active={onList || (!onNew && pathname.startsWith("/admin/"))} icon={<IconNote className="size-5" />} />
      <RailLink href="/admin/new" label="New post" active={onNew} icon={<IconPlus className="size-5" />} />
      <RailLink href="/" label="View public site" external icon={<IconExternal className="size-5" />} />
    </>
  );
  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col lg:flex-row">
        <aside className="sticky top-0 z-30 hidden h-dvh w-[72px] shrink-0 flex-col items-center justify-between bg-sidebar py-5 lg:flex">
          <div className="flex flex-col items-center gap-2">
            <Link href="/admin" aria-label="DevNotes" className="mb-3 flex size-10 items-center justify-center">
              <LogoMark className="size-10" />
            </Link>
            {links}
          </div>
          <div className="flex flex-col items-center gap-2 [&_button]:text-sidebar-muted">
            <ThemeMenu className="[&>button]:text-sidebar-muted [&>button]:hover:bg-sidebar-hover [&>button]:hover:text-white" />
            <SignOut />
          </div>
        </aside>

        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 bg-sidebar px-3 lg:hidden">
          <span className="mr-auto flex items-center gap-2 font-semibold text-white">
            <LogoMark className="size-6" /> DevNotes
          </span>
          {links}
          <ThemeMenu className="[&>button]:text-sidebar-muted [&>button]:hover:bg-sidebar-hover [&>button]:hover:text-white" />
          <SignOut />
        </header>

        <div className="min-w-0 flex-1 p-3 sm:p-5">
          <div className="min-h-full rounded-2xl bg-surface p-4 sm:p-8">{children}</div>
        </div>
      </div>
    </ToastProvider>
  );
}
