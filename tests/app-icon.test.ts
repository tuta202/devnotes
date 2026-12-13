import { existsSync } from "node:fs";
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
