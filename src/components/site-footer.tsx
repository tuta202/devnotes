import { SITE_AUTHOR } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="mx-auto flex max-w-5xl xl:max-w-6xl 2xl:max-w-7xl flex-col gap-1 px-4 py-6 text-label text-fg-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 {SITE_AUTHOR}. All rights reserved.</p>
        <a href="/rss.xml" className="font-medium hover:text-fg">
          RSS
        </a>
      </div>
    </footer>
  );
}
