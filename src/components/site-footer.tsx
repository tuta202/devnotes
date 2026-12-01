import { SITE_NAME } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="mx-auto flex max-w-5xl flex-col gap-1 px-4 py-6 text-label text-fg-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {new Date().getFullYear()} {SITE_NAME}. Ghi chú và bài viết về công nghệ.
        </p>
        <a href="/rss.xml" className="font-medium hover:text-fg">
          RSS
        </a>
      </div>
    </footer>
  );
}
