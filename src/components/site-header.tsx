import Link from "next/link";
import { ThemeMenu } from "@/components/theme-menu";
import { buttonClass } from "@/components/ui/button";
import { IconSearch } from "@/components/ui/icons";
import { LogoMark } from "@/components/logo-mark";
import { SearchShortcut } from "@/components/search-shortcut";
import { SITE_NAME } from "@/lib/site";

export function SiteHeader() {
  return (
    <header data-focus-hide className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur print:hidden">
      <div className="mx-auto flex h-16 max-w-5xl xl:max-w-6xl 2xl:max-w-7xl items-center gap-2 px-4">
        <Link href="/" className="mr-auto flex items-center gap-2.5 font-semibold tracking-tight text-fg">
          <span className="flex size-9 items-center justify-center rounded-full bg-brand text-on-brand" aria-hidden>
            <LogoMark className="size-[18px]" />
          </span>
          {SITE_NAME}
        </Link>

        <form action="/search" role="search" className="relative hidden sm:block">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input
            id="site-search"
            type="search"
            name="q"
            placeholder="Search posts…  (/)"
            aria-label="Search posts"
            maxLength={100}
            className="h-10 w-56 rounded-lg border border-border bg-surface-2 pl-9 pr-3 text-meta text-fg placeholder:text-fg-subtle focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0"
          />
        </form>
        <Link href="/search" aria-label="Search" className="flex size-10 items-center justify-center rounded-xl text-fg-muted hover:bg-surface-2 hover:text-fg sm:hidden">
          <IconSearch className="size-5" />
        </Link>
        <Link href="/series" className="hidden h-10 items-center rounded-lg px-3 text-meta font-medium text-fg-muted hover:bg-surface-2 hover:text-fg sm:flex">
          Series
        </Link>
        <Link href="/tags" className="hidden h-10 items-center rounded-lg px-3 text-meta font-medium text-fg-muted hover:bg-surface-2 hover:text-fg sm:flex">
          Tags
        </Link>
        <Link href="/saved" className="hidden h-10 items-center rounded-lg px-3 text-meta font-medium text-fg-muted hover:bg-surface-2 hover:text-fg sm:flex">
          Saved
        </Link>
        <ThemeMenu />
        <SearchShortcut inputId="site-search" />
        <Link href="/login" className={buttonClass({ variant: "secondary", size: "sm" })}>
          Sign in
        </Link>
      </div>
    </header>
  );
}
