import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

// Plus Jakarta Sans (OFL) in Latin and Vietnamese cuts; the renderer falls back from one to the other per character.
const FILES = [
  ["plus-jakarta-sans-latin-700-normal.woff", 700],
  ["plus-jakarta-sans-vietnamese-700-normal.woff", 700],
  ["plus-jakarta-sans-latin-500-normal.woff", 500],
  ["plus-jakarta-sans-vietnamese-500-normal.woff", 500],
] as const;

async function loadFonts() {
  return Promise.all(
    FILES.map(async ([file, weight]) => ({
      name: "Jakarta",
      weight,
      style: "normal" as const,
      data: await readFile(join(process.cwd(), "src/assets/fonts", file)),
    })),
  );
}

/** The 1200×630 card shown when a link is shared: navy like the admin rail, white title. */
export async function renderOgCard({ title, kicker, footer }: { title: string; kicker?: string; footer?: string }) {
  const size = title.length > 90 ? 48 : title.length > 55 ? 58 : 70;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#111827", color: "#ffffff", padding: 72, fontFamily: "Jakarta" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 700 }}>
          <svg width="52" height="52" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#111827" /><path d="M20 12h16l12 12v24a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z" fill="#ffffff" /><path d="M36 12v8a4 4 0 0 0 4 4h8z" fill="#cbd5e1" /><rect x="22" y="30" width="16" height="4" rx="2" fill="#3b82f6" /><rect x="22" y="38" width="20" height="3" rx="1.5" fill="#cbd5e1" /><rect x="22" y="44" width="14" height="3" rx="1.5" fill="#cbd5e1" /></svg>
          DevNotes
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {kicker && <div style={{ fontSize: 28, fontWeight: 500, color: "#9aa8bd" }}>{kicker}</div>}
          <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.15, letterSpacing: -1, lineClamp: 4 }}>{title}</div>
        </div>
        <div style={{ fontSize: 26, fontWeight: 500, color: "#9aa8bd", display: "flex" }}>{footer ?? " "}</div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
