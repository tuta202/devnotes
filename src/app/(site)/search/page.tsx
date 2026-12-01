import type { Metadata } from "next";
import { NoteCard } from "@/components/note-card";
import { IconSearch } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { searchNotes } from "@/lib/notes";

export const metadata: Metadata = { title: "Tìm kiếm", robots: { index: false } };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 100).trim() ?? "";
  const results = q ? await searchNotes(q) : [];
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-fg">Tìm kiếm</h1>
      <form action="/search" role="search" className="relative max-w-xl">
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
        <Input type="search" name="q" defaultValue={q} placeholder="Từ khóa, ví dụ: docker compose" aria-label="Từ khóa" maxLength={100} className="h-11 pl-9" autoFocus={!q} />
      </form>
      {q && (
        <p className="text-meta text-fg-muted">
          {results.length > 0 ? `${results.length} kết quả cho “${q}”` : `Không có kết quả cho “${q}”.`}
        </p>
      )}
      <div className="grid gap-4">
        {results.map((n) => (
          <NoteCard key={n.slug} note={n} />
        ))}
      </div>
    </div>
  );
}
