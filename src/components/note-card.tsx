import Link from "next/link";
import { TagChip } from "@/components/tag-chip";
import type { NoteSummary } from "@/lib/notes";
import { formatDate } from "@/lib/text";

/** The whole card is one link (the title's ::after covers it); tags sit above it so they stay separate links. */
export function NoteCard({ note }: { note: NoteSummary }) {
  return (
    <article className="relative rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-fg-subtle sm:p-6">
      <p className="text-label text-fg-muted">
        <time dateTime={note.published_at ?? undefined}>{formatDate(note.published_at)}</time>
      </p>
      <h2 className="mt-1 text-section font-semibold tracking-tight text-fg">
        <Link href={`/p/${note.slug}`} className="after:absolute after:inset-0 after:rounded-2xl">
          {note.title}
        </Link>
      </h2>
      {note.excerpt && <p className="mt-2 line-clamp-3 text-body text-fg-muted">{note.excerpt}</p>}
      {note.tags.length > 0 && (
        <div className="relative z-10 mt-4 flex flex-wrap gap-1.5">
          {note.tags.map((t) => (
            <TagChip key={t} tag={t} />
          ))}
        </div>
      )}
    </article>
  );
}
