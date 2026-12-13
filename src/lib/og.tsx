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

export async function renderOgCard({ title, kicker, footer }: { title: string; kicker?: string; footer?: string }) {
  const size = title.length > 90 ? 48 : title.length > 55 ? 58 : 70;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0f3f39", color: "#ffffff", padding: 72, fontFamily: "Jakarta" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 700 }}>
          <div style={{ width: 52, height: 52, borderRadius: 26, background: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0f6b5f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6.5 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M8.5 3v18" /><path d="M12.5 3v8l2.25-1.8L17 11V3" /></svg>
          </div>
          DevNotes
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {kicker && <div style={{ fontSize: 28, fontWeight: 500, color: "#a9c8c0" }}>{kicker}</div>}
          <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.15, letterSpacing: -1, lineClamp: 4 }}>{title}</div>
        </div>
        <div style={{ fontSize: 26, fontWeight: 500, color: "#a9c8c0", display: "flex" }}>{footer ?? " "}</div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
