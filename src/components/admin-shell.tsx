"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState, ViewTransition } from "react";
import { AccountMenu } from "@/components/account-menu";
import { LogoMark } from "@/components/logo-mark";
import { ThemeMenu } from "@/components/theme-menu";
import { buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ToastProvider } from "@/components/ui/toast";
import { IconChevronRight, IconClock, IconClose, IconMenu, IconNote, IconPlus, IconSearch, IconSignOut, IconUsers } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/** Numbered list: the series entry. Drawn here, not in the shared icon file, which is kept identical in both repositories. */
function IconSeries({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d="M10 6h10M10 12h10M10 18h10" />
      <path d="M4 5.5l1.5-1V9M4 14.5c0-1 1.2-1.5 1.8-1 .6.5.2 1.3-.4 1.8L4 16.8h2M4 20h2.2" />
    </svg>
  );
}

const itemClass = "flex min-h-11 items-center gap-3 rounded-xl px-3 text-meta font-medium transition-colors duration-150";
const itemIdle = "text-sidebar-fg hover:bg-sidebar-hover hover:text-fg";

function NavItem({ href, label, active, icon, onNavigate, badge }: { href: string; label: string; active: boolean; icon: React.ReactNode; onNavigate?: () => void; /** notes due for review (nothing when 0) */ badge?: number }) {
  return (
    <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cn(itemClass, active ? "bg-sidebar-active font-semibold text-sidebar-active-fg" : itemIdle)}>
      <span className="flex size-6 shrink-0 items-center justify-center">{icon}</span>
      <span className="truncate">{label}</span>
      {badge ? (
        <span className="ml-auto rounded-full bg-brand px-2 text-label font-semibold text-on-brand tabular-nums">
          {badge > 99 ? "99+" : badge}
          <span className="sr-only"> due</span>
        </span>
      ) : null}
    </Link>
  );
}

function NavList({ onNavigate, dueCount, isOwner }: { onNavigate?: () => void; dueCount: number; isOwner: boolean }) {
  const pathname = usePathname();
  const onNew = pathname === "/admin/new";
  const onReview = pathname === "/admin/review" || pathname.startsWith("/admin/review/");
  const onSeries = pathname === "/admin/series" || pathname.startsWith("/admin/series/");
  const onPeople = pathname === "/admin/users" || pathname.startsWith("/admin/users/");
  const onAccount = pathname === "/admin/account";
  const onPosts = pathname === "/admin" || (pathname.startsWith("/admin/") && !onNew && !onReview && !onSeries && !onPeople && !onAccount && !pathname.startsWith("/admin/export"));
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {/* Writing is the one thing this menu is opened for that is not "go and look", so it is drawn as a button. */}
      <Link href="/admin/new" onClick={onNavigate} aria-current={onNew ? "page" : undefined} className={buttonClass({ className: "mb-3 w-full" })}>
        <IconPlus className="size-5" />
        New post
      </Link>
      <NavItem href="/admin" label="Posts" active={onPosts} icon={<IconNote className="size-5" />} onNavigate={onNavigate} />
      <NavItem href="/admin/series" label="Series" active={onSeries} icon={<IconSeries className="size-5" />} onNavigate={onNavigate} />
      <NavItem href="/admin/review" label="Review" active={onReview} badge={dueCount} icon={<IconClock className="size-5" />} onNavigate={onNavigate} />
      {isOwner && <NavItem href="/admin/users" label="People" active={onPeople} icon={<IconUsers className="size-5" />} onNavigate={onNavigate} />}
    </nav>
  );
}

function SignOut() {
  return (
    <form action="/auth/signout" method="post" className="w-full">
      <button aria-label="Sign out" className={cn(itemClass, "w-full", itemIdle)}>
        <span className="flex size-6 shrink-0 items-center justify-center">
          <IconSignOut className="size-5" />
        </span>
        Sign out
      </button>
    </form>
  );
}

function Logo() {
  return (
    <Link href="/admin" aria-label="DevNotes home" className="flex min-h-11 items-center gap-2.5 rounded-xl px-1.5 font-serif text-section font-bold text-fg">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand text-on-brand">
        <LogoMark className="size-5" />
      </span>
      DevNotes
    </Link>
  );
}

function Breadcrumbs() {
  const pathname = usePathname();
  const crumbs: { label: string; href?: string }[] =
    pathname === "/admin/series" ? [{ label: "Series" }] : pathname.startsWith("/admin/series/") ? [{ label: "Series", href: "/admin/series" }, { label: "Order" }] : pathname === "/admin/review" ? [{ label: "Review" }] : pathname.startsWith("/admin/review/") ? [{ label: "Review", href: "/admin/review" }, { label: "Read again" }] : pathname === "/admin" ? [{ label: "Posts" }] : pathname === "/admin/users" ? [{ label: "People" }] : pathname === "/admin/users/new" ? [{ label: "People", href: "/admin/users" }, { label: "New person" }] : pathname.startsWith("/admin/users/") ? [{ label: "People", href: "/admin/users" }, { label: "Person" }] : pathname === "/admin/account" ? [{ label: "Account" }] : []; // the editor has its own way back, in the bar that stays in view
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

export function AdminShell({ user, dueCount = 0, isOwner = false, children }: { user: { email: string }; dueCount?: number; /** the owner of the site: may add and manage people */ isOwner?: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  // The drawer is tied to the route it was opened on, so any navigation closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawer = drawerPath === pathname;
  const setDrawer = (open: boolean) => setDrawerPath(open ? pathname : null);

  return (
    <ToastProvider>
      <div className="min-h-dvh bg-surface">
        <div className="flex min-h-dvh w-full">
          <aside data-focus-hide className="sticky top-0 hidden h-dvh w-52 shrink-0 flex-col self-start border-r border-border bg-sidebar px-3 py-4 lg:flex print:hidden">
            <Logo />
            <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
              <NavList dueCount={dueCount} isOwner={isOwner} />
            </div>
            <SignOut />
          </aside>

          <Dialog open={drawer} onClose={() => setDrawer(false)} label="Navigation" variant="left">
            <div className="flex h-full min-h-dvh flex-col bg-sidebar p-4 text-sidebar-fg">
              <div className="mb-6 flex items-center justify-between">
                <Logo />
                <button onClick={() => setDrawer(false)} aria-label="Close navigation" className="flex size-9 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-fg">
                  <IconClose />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <NavList onNavigate={() => setDrawer(false)} dueCount={dueCount} isOwner={isOwner} />
              </div>
              <div className="mt-4 border-t border-border pt-3">
                <p className="truncate px-3 pb-2 text-label text-sidebar-muted">{user.email}</p>
                <SignOut />
              </div>
            </div>
          </Dialog>

          <div className="min-w-0 flex-1 lg:px-8">
            <header data-focus-hide className="[view-transition-name:shell-header] sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border-subtle bg-surface/90 px-4 backdrop-blur sm:px-6 lg:static lg:h-16 lg:border-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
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
              <ViewTransition default="none" update="page">
                <div>{children}</div>
              </ViewTransition>
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
