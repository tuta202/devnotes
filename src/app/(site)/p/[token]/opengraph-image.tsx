import { OG_SIZE, renderOgCard } from "@/lib/og";
import { getSharedNote } from "@/lib/notes";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { formatDate, readingMinutes } from "@/lib/text";

export const alt = SITE_NAME;
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 86400; // seconds

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const note = await getSharedNote(token);
  if (!note) return renderOgCard({ title: SITE_DESCRIPTION, kicker: SITE_NAME });
  return renderOgCard({
    title: note.title,
    footer: [formatDate(note.updated_at), `${readingMinutes(note.content_md)} min read`].join("  ·  "),
  });
}
