import { NoteCard } from "@/components/note-card";
import { TagChip } from "@/components/tag-chip";
import { listPublished, listTags } from "@/lib/notes";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

export default async function Home() {
  const [notes, tags] = await Promise.all([listPublished(), listTags()]);
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-fg sm:text-4xl">{SITE_NAME}</h1>
        <p className="max-w-xl text-body text-fg-muted">{SITE_DESCRIPTION}</p>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Popular tags">
            {tags.slice(0, 12).map((t) => (
              <TagChip key={t.tag} tag={t.tag} count={t.note_count} />
            ))}
          </div>
        )}
      </section>

      {notes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-fg-muted">No posts have been published yet.</p>
      ) : (
        <div className="grid gap-4">
          {notes.map((n) => (
            <NoteCard key={n.slug} note={n} />
          ))}
        </div>
      )}
    </div>
  );
}
