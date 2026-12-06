import Link from "next/link";
import { LogoMark } from "@/components/logo-mark";
import { ThemeMenu } from "@/components/theme-menu";
import { SITE_NAME } from "@/lib/site";

/**
 * The frame around a note that is being read: a slim top bar (the name, light/dark, one action) and a wide centred column. A note shared
 * by link (/p/<token>) and your own reading page (/admin/<id>/read) both sit in it, so the two look and behave the same.
 * It reads no cookies: the shared page is cached.
 */
export function ReaderFrame({ home, action, children }: { home: string; action: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header data-focus-hide className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-4 xl:max-w-6xl 2xl:max-w-7xl">
          <Link href={home} className="mr-auto flex items-center gap-2.5 font-semibold tracking-tight text-fg">
            <span className="flex size-9 items-center justify-center rounded-full bg-brand text-on-brand" aria-hidden>
              <LogoMark className="size-[18px]" />
            </span>
            {SITE_NAME}
          </Link>
          <ThemeMenu />
          {action}
        </div>
      </header>
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10 xl:max-w-6xl 2xl:max-w-7xl">{children}</main>
    </>
  );
}
