import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => {
  const font = () => ({ variable: "" });
  return { Geist_Mono: font, Plus_Jakarta_Sans: font, Source_Serif_4: font };
});

describe("browser tab icon", () => {
  // Once metadata has `icons` (even only `apple`), Next.js no longer adds the link for src/app/icon.svg by itself.
  it("is named in the root metadata", async () => {
    const { metadata } = await import("../src/app/layout");
    expect(metadata.icons).toMatchObject({ icon: "/icon.svg" });
    expect(existsSync("src/app/icon.svg")).toBe(true);
  });
});

// The mark is drawn by hand in each of these, because none of them can import the others.
describe("app mark", () => {
  const paths = (file: string) => [...readFileSync(file, "utf8").matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);

  it.each(["public/logo.svg", "src/components/logo-mark.tsx", "src/lib/og.tsx", "scripts/make-pwa-icons.mjs"])("%s draws the tab icon's mark", (file) => {
    expect(paths(file)).toEqual(paths("src/app/icon.svg"));
  });
});
