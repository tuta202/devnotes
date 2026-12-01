import { listPublished } from "@/lib/notes";
import { SITE_AUTHOR, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export const revalidate = 86400; // seconds; saving a note refreshes the pages right away

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET() {
  const notes = await listPublished({ limit: 50 });
  const items = notes
    .map(
      (n) => `<item><title>${esc(n.title)}</title><link>${SITE_URL}/p/${n.slug}</link><guid>${SITE_URL}/p/${n.slug}</guid>` +
        (n.published_at ? `<pubDate>${new Date(n.published_at).toUTCString()}</pubDate>` : "") +
        `<dc:creator>${esc(SITE_AUTHOR)}</dc:creator><description>${esc(n.excerpt)}</description></item>`,
    )
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>${esc(SITE_NAME)}</title><link>${SITE_URL}</link><description>${esc(SITE_DESCRIPTION)}</description><language>vi</language>${items}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
