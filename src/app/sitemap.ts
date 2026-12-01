import type { MetadataRoute } from "next";
import { listPublishedSlugs, listSeries, listTags } from "@/lib/notes";
import { SITE_URL } from "@/lib/site";

export const revalidate = 86400; // seconds

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [notes, tags, series] = await Promise.all([listPublishedSlugs().catch(() => []), listTags().catch(() => []), listSeries().catch(() => [])]);
  return [
    { url: SITE_URL },
    { url: `${SITE_URL}/tags` },
    { url: `${SITE_URL}/series` },
    ...notes.map((n) => ({ url: `${SITE_URL}/p/${n.slug}`, lastModified: n.updated_at })),
    ...tags.map((t) => ({ url: `${SITE_URL}/tag/${encodeURIComponent(t.tag)}` })),
    ...series.map((s) => ({ url: `${SITE_URL}/series/${s.series_slug}` })),
  ];
}
