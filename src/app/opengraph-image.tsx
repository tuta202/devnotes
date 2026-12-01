import { OG_SIZE, renderOgCard } from "@/lib/og";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const alt = SITE_NAME;
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return renderOgCard({ title: SITE_DESCRIPTION, kicker: SITE_NAME });
}
