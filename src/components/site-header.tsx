import Link from "next/link";
import { ThemeMenu } from "@/components/theme-menu";
import { buttonClass } from "@/components/ui/button";
import { LogoMark } from "@/components/logo-mark";
import { SITE_NAME } from "@/lib/site";

/** The bar above a note somebody shared by link: where it comes from, and a way into the notebook. */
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
        <ThemeMenu />
        <Link href="/login" className={buttonClass({ variant: "secondary", size: "sm" })}>
          Sign in
        </Link>
      </div>
    </header>
  );
}
