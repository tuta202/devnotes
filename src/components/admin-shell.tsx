"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AccountMenu } from "@/components/account-menu";
import { LogoMark } from "@/components/logo-mark";
import { ThemeMenu } from "@/components/theme-menu";
import { Dialog } from "@/components/ui/dialog";
import { ToastProvider } from "@/components/ui/toast";
import { IconChevronRight, IconClock, IconClose, IconMenu, IconNote, IconPlus, IconSearch, IconSignOut, IconUsers } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

type Variant = "rail" | "drawer";

/** Numbered list: the series entry. Drawn here, not in the shared icon file, which is kept identical in both repositories. */
function IconSeries({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d="M10 6h10M10 12h10M10 18h10" />
      <path d="M4 5.5l1.5-1V9M4 14.5c0-1 1.2-1.5 1.8-1 .6.5.2 1.3-.4 1.8L4 16.8h2M4 20h2.2" />
    </svg>
  );
}

function NavItem({
  href, label, active, icon, variant, onNavigate, external, badge,
}: { href: string; label: string; active: boolean; icon: React.ReactNode; variant: Variant; onNavigate?: () => void; external?: boolean; badge?: number }) {
  const ext = external ? { target: "_blank", rel: "noopener" } : {};
  if (variant === "drawer") {
    return (
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        {...ext}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3 text-body font-medium transition-colors duration-150",
          active ? "bg-sidebar-active text-white" : "text-sidebar-fg hover:bg-sidebar-hover hover:text-white",
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center">{icon}</span>
        <span className="truncate">{label}</span>
        {badge ? <span className="ml-auto rounded-full bg-white px-2 text-label font-semibold text-sidebar">{badge}</span> : null}
      </Link>
    );
  }
  return (
    <Link
      href={href}
      aria-label={badge ? `${label} (${badge} due)` : label}
      aria-current={active ? "page" : undefined}
      {...ext}
      className={cn(
        "group relative flex size-11 items-center justify-center rounded-xl transition-colors duration-150",
        active ? "bg-sidebar-active text-white" : "text-sidebar-muted hover:bg-sidebar-hover hover:text-white",
      )}
    >
      {icon}
      {badge ? (
        <span aria-hidden className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-semibold leading-5 text-sidebar ring-2 ring-sidebar">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-sidebar px-2.5 py-1.5 text-label font-medium text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
      </span>
    </Link>
  );
}

function NavList({ variant, onNavigate, dueCount, isOwner }: { variant: Variant; onNavigate?: () => void; dueCount: number; isOwner: boolean }) {
  const pathname = usePathname();
  const onNew = pathname === "/admin/new";
  const onReview = pathname === "/admin/review" || pathname.startsWith("/admin/review/");
  const onSeries = pathname === "/admin/series" || pathname.startsWith("/admin/series/");
  const onPeople = pathname === "/admin/users" || pathname.startsWith("/admin/users/");
  const onAccount = pathname === "/admin/account";
  const onPosts = pathname === "/admin" || (pathname.startsWith("/admin/") && !onNew && !onReview && !onSeries && !onPeople && !onAccount && !pathname.startsWith("/admin/export"));
  const drawer = variant === "drawer";
  return (
    <nav aria-label="Main" className={cn("flex flex-col", drawer ? "gap-1" : "items-center gap-2")}>
      <NavItem href="/admin" label="Posts" active={onPosts} icon={<IconNote className="size-5" />} variant={variant} onNavigate={onNavigate} />
      <NavItem href="/admin/series" label="Series" active={onSeries} icon={<IconSeries className="size-5" />} variant={variant} onNavigate={onNavigate} />
      <NavItem href="/admin/review" label="Review" active={onReview} badge={dueCount} icon={<IconClock className="size-5" />} variant={variant} onNavigate={onNavigate} />
      <NavItem href="/admin/new" label="New post" active={onNew} icon={<IconPlus className="size-5" />} variant={variant} onNavigate={onNavigate} />
      {isOwner && <NavItem href="/admin/users" label="People" active={onPeople} icon={<IconUsers className="size-5" />} variant={variant} onNavigate={onNavigate} />}
      {drawer ? <span className="my-2 h-px bg-white/10" aria-hidden /> : <span className="my-1 h-px w-6 bg-white/10" aria-hidden />}
    </nav>
  );
}

function SignOut({ variant }: { variant: Variant }) {
  const drawer = variant === "drawer";
  return (
    <form action="/auth/signout" method="post" className={drawer ? "w-full" : undefined}>
      <button
        aria-label="Sign out"
        className={cn(
          "group relative flex items-center rounded-xl text-sidebar-muted transition-colors duration-150 hover:bg-sidebar-hover hover:text-white",
          drawer ? "min-h-11 w-full gap-3 px-3 text-body font-medium" : "size-11 justify-center",
        )}
      >
        <IconSignOut className="size-5" />
        {drawer ? (
          "Sign out"
        ) : (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-sidebar px-2.5 py-1.5 text-label font-medium text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            Sign out
          </span>
        )}
      </button>
    </form>
  );
}

function Logo({ className, mark }: { className?: string; mark: string }) {
  return (
    <Link href="/admin" aria-label="DevNotes home" className={cn("flex size-11 items-center justify-center rounded-full bg-white text-sidebar", className)}>
      <LogoMark className={mark} />
    </Link>
  );
}

function Breadcrumbs() {
  const pathname = usePathname();
  const crumbs: { label: string; href?: string }[] =
    pathname === "/admin/series" ? [{ label: "Series" }] : pathname.startsWith("/admin/series/") ? [{ label: "Series", href: "/admin/series" }, { label: "Order" }] : pathname === "/admin/review" ? [{ label: "Review" }] : pathname.startsWith("/admin/review/") ? [{ label: "Review", href: "/admin/review" }, { label: "Read again" }] : pathname === "/admin" ? [{ label: "Posts" }] : pathname === "/admin/users" ? [{ label: "People" }] : pathname === "/admin/users/new" ? [{ label: "People", href: "/admin/users" }, { label: "New person" }] : pathname.startsWith("/admin/users/") ? [{ label: "People", href: "/admin/users" }, { label: "Person" }] : pathname === "/admin/account" ? [{ label: "Account" }] : pathname === "/admin/new" ? [{ label: "Posts", href: "/admin" }, { label: "New post" }] : [{ label: "Posts", href: "/admin" }, { label: "Edit post" }];
  // A top-level page already names itself in its title: a breadcrumb of one item would only repeat it.
  if (crumbs.length < 2) return null;
  return (
    <nav aria-label="Breadcrumb" data-focus-hide className="mb-2 print:hidden">
      <ol className="flex items-center gap-1.5 text-meta">
        {crumbs.map((c, i) => (
          <li key={c.label} className="flex items-center gap-1.5">
            {i > 0 && <IconChevronRight className="size-3.5 text-fg-subtle" />}
            {c.href && i < crumbs.length - 1 ? (
              <Link href={c.href} className="inline-flex min-h-6 items-center text-fg-muted transition-colors hover:text-fg">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-medium text-fg">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Search box in the top bar: it filters the post list by title. */
function PostSearch() {
  const pathname = usePathname();
  const query = useSearchParams().get("q") ?? "";
  const onList = pathname === "/admin";
  return (
    <form action="/admin" role="search" className="relative min-w-0 flex-1 sm:max-w-sm">
      <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted" />
      <input
        key={onList ? query : ""}
        name="q"
        defaultValue={onList ? query : ""}
        type="search"
        maxLength={100}
        placeholder="Search titles and text"
        aria-label="Search my posts: titles and text"
        className="h-10 w-full rounded-xl bg-surface-2 pl-10 pr-3 text-meta text-fg placeholder:text-fg-muted transition-colors duration-150 hover:bg-border-subtle focus-visible:bg-surface focus-visible:outline-2 focus-visible:outline-offset-0"
      />
    </form>
  );
}

/**
 * The layout of cloud-cert-prep: a floating rounded icon rail on the left, and on the right a top bar with search,
 * the light/dark button and the account avatar. On a phone the rail becomes a drawer behind the menu button.
 */
export function AdminShell({ user, dueCount = 0, isOwner = false, children }: { user: { email: string }; dueCount?: number; /** the owner of the site: may add and manage people */ isOwner?: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  // The drawer is tied to the route it was opened on, so any navigation closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawer = drawerPath === pathname;
  const setDrawer = (open: boolean) => setDrawerPath(open ? pathname : null);

  return (
    <ToastProvider>
      <div className="min-h-dvh bg-surface">
        <div className="flex min-h-dvh w-full lg:gap-8 lg:p-3">
          {/* Floating, rounded icon rail (desktop) */}
          <aside data-focus-hide className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-[72px] shrink-0 self-start lg:block print:hidden">
            <div className="flex h-full flex-col items-center rounded-[22px] bg-sidebar py-5 shadow-xl shadow-slate-900/10">
              <Logo mark="size-5" />
              <div className="mt-6 min-h-0 flex-1">
                <NavList variant="rail" dueCount={dueCount} isOwner={isOwner} />
              </div>
              <SignOut variant="rail" />
            </div>
          </aside>

          {/* Mobile drawer */}
          <Dialog open={drawer} onClose={() => setDrawer(false)} label="Navigation" variant="left">
            <div className="flex h-full min-h-dvh flex-col bg-sidebar p-4 text-sidebar-fg">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Logo className="size-10" mark="size-5" />
                  <span className="text-card font-semibold text-white">DevNotes</span>
                </div>
                <button onClick={() => setDrawer(false)} aria-label="Close navigation" className="flex size-9 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-white">
                  <IconClose />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <NavList variant="drawer" onNavigate={() => setDrawer(false)} dueCount={dueCount} isOwner={isOwner} />
              </div>
              <div className="mt-4 border-t border-white/10 pt-3">
                <p className="truncate px-3 pb-2 text-label text-sidebar-muted">{user.email}</p>
                <SignOut variant="drawer" />
              </div>
            </div>
          </Dialog>

          <div className="min-w-0 flex-1 lg:pr-5">
            <header data-focus-hide className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border-subtle bg-surface/90 px-4 backdrop-blur sm:px-6 lg:static lg:h-16 lg:border-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
              <button onClick={() => setDrawer(true)} aria-label="Open navigation" className="-ml-1.5 flex size-10 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden">
                <IconMenu />
              </button>
              <Suspense fallback={<div className="min-w-0 flex-1 sm:max-w-sm" />}>
                <PostSearch />
              </Suspense>
              <div className="ml-auto flex items-center gap-2.5">
                <ThemeMenu />
                <span className="hidden max-w-48 truncate text-meta font-medium text-fg-muted sm:block">{user.email}</span>
                <AccountMenu email={user.email} />
              </div>
            </header>

            <main id="main-content" className="px-4 pb-10 pt-4 sm:px-6 lg:px-0 lg:pt-2">
              <Breadcrumbs />
              {children}
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
