import { SITE_AUTHOR } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer data-focus-hide className="mt-auto border-t border-border bg-surface print:hidden">
      <div className="mx-auto flex max-w-5xl xl:max-w-6xl 2xl:max-w-7xl flex-col gap-1 px-4 py-6 text-label text-fg-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 {SITE_AUTHOR}. All rights reserved.</p>
        <nav aria-label="Footer" className="flex gap-4">
          <a href="/saved" className="font-medium hover:text-fg">
            Saved
          </a>
          <a href="/rss.xml" className="font-medium hover:text-fg">
            RSS
          </a>
        </nav>
      </div>
    </footer>
  );
}
