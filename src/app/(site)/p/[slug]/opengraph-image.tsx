import { OG_SIZE, renderOgCard } from "@/lib/og";
import { getPublicNote } from "@/lib/notes";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { formatDate, readingMinutes } from "@/lib/text";

export const alt = SITE_NAME;
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 86400; // seconds

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const note = await getPublicNote(slug);
  if (!note) return renderOgCard({ title: SITE_DESCRIPTION, kicker: SITE_NAME });
  return renderOgCard({
    title: note.title,
    kicker: note.tags.length > 0 ? note.tags.slice(0, 4).map((t) => `#${t}`).join("  ") : undefined,
    footer: [note.published_at ? formatDate(note.published_at) : null, `${readingMinutes(note.content_md)} phút đọc`].filter(Boolean).join("  ·  "),
  });
}
