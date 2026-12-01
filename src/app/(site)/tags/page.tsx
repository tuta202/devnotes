import type { Metadata } from "next";
import { TagChip } from "@/components/tag-chip";
import { listTags } from "@/lib/notes";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away
export const metadata: Metadata = { title: "Tất cả tag" };

export default async function TagsPage() {
  const tags = await listTags();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-fg">Tất cả tag</h1>
      {tags.length === 0 ? (
        <p className="text-fg-muted">Chưa có tag nào.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <TagChip key={t.tag} tag={t.tag} count={t.note_count} className="px-3 py-1 text-meta" />
          ))}
        </div>
      )}
    </div>
  );
}
