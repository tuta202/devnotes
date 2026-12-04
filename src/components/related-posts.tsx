import Link from "next/link";
import type { NoteSummary } from "@/lib/notes";
import { formatDate } from "@/lib/text";

/** "Keep reading": a few notes that share tags with this one. */
export function RelatedPosts({ notes }: { notes: NoteSummary[] }) {
  if (notes.length === 0) return null;
  return (
    <section data-focus-hide aria-labelledby="related" className="mt-10 border-t border-border pt-6 print:hidden">
      <h2 id="related" className="text-label font-semibold uppercase tracking-wide text-fg-muted">
        Keep reading
      </h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-3">
        {notes.map((n) => (
          <li key={n.slug} className="relative rounded-xl border border-border bg-surface p-4 transition-colors hover:border-fg-subtle">
            <p className="text-label text-fg-muted">{n.published_at ? formatDate(n.published_at) : ""}</p>
            <Link href={`/p/${n.slug}`} className="mt-1 block font-semibold leading-snug text-fg after:absolute after:inset-0 after:rounded-xl">
              {n.title}
            </Link>
            {n.excerpt && <p className="mt-1.5 line-clamp-2 text-meta text-fg-muted">{n.excerpt}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
