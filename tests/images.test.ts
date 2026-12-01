import { describe, expect, it } from "vitest";
import { KEEP_BYTES, MAX_EDGE, MAX_INPUT_BYTES, altFromFileName, formatBytes, imageProblem, planImage, typeForExt } from "@/lib/images";
import { findLocalImages, rewriteLocalImages } from "@/lib/markdown-images";

describe("imageProblem", () => {
  it("accepts png/jpeg/webp/gif within the size limit", () => {
    expect(imageProblem({ type: "image/png", size: 1000 })).toBeNull();
    expect(imageProblem({ type: "image/webp", size: 5 * 1024 * 1024 })).toBeNull();
  });
  it("rejects svg, other files, empty and oversized files", () => {
    expect(imageProblem({ type: "image/svg+xml", size: 10 })).not.toBeNull();
    expect(imageProblem({ type: "application/pdf", size: 10 })).not.toBeNull();
    expect(imageProblem({ type: "image/png", size: 0 })).not.toBeNull();
    expect(imageProblem({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).not.toBeNull();
  });
  it("maps extensions to types", () => {
    expect(typeForExt(".JPG")).toBe("image/jpeg");
    expect(typeForExt("svg")).toBeUndefined();
  });
  it("derives alt text from the file name", () => {
    expect(altFromFileName("so-do_mang.png")).toBe("so do mang");
    expect(altFromFileName("image.png")).toBe("image");
    expect(altFromFileName("Screenshot 12.png")).toBe("image");
  });
});

describe("local images in Markdown", () => {
  const md = [
    "![a](./img/one.png) and ![b](two.jpg \"Title\") and ![c](<my pic.png>)",
    "![remote](https://x.dev/r.png) ![abs](/static/a.png) ![data](data:image/png;base64,AAA)",
    "![enc](img/with%20space.png?raw=1)",
    "```md",
    "![in code](./not-touched.png)",
    "```",
  ].join("\n");

  it("finds only local images outside code fences", () => {
    expect(findLocalImages(md)).toEqual(["./img/one.png", "two.jpg", "my pic.png", "img/with space.png"]);
  });
  it("rewrites the ones it can resolve and keeps titles", () => {
    const out = rewriteLocalImages(md, (p) => (p === "./img/one.png" ? "https://cdn/1.png" : p === "two.jpg" ? "https://cdn/2.jpg" : null));
    expect(out).toContain("![a](https://cdn/1.png)");
    expect(out).toContain('![b](https://cdn/2.jpg "Title")');
    expect(out).toContain("![c](<my pic.png>)"); // not resolved: unchanged
    expect(out).toContain("![remote](https://x.dev/r.png)");
    expect(out).toContain("![in code](./not-touched.png)");
  });
});

describe("planImage", () => {
  const big = KEEP_BYTES + 1;
  it("leaves GIFs alone, even huge ones", () => {
    expect(planImage({ type: "image/gif", size: 9_000_000, width: 4000, height: 3000 })).toEqual({ compress: false });
  });
  it("keeps small images that already fit", () => {
    expect(planImage({ type: "image/png", size: KEEP_BYTES, width: MAX_EDGE, height: 800 })).toEqual({ compress: false });
  });
  it("re-encodes a heavy image without enlarging it", () => {
    expect(planImage({ type: "image/png", size: big, width: 1200, height: 800 })).toEqual({ compress: true, width: 1200, height: 800 });
  });
  it("scales the longest side down to MAX_EDGE and keeps the proportions", () => {
    expect(planImage({ type: "image/jpeg", size: 4_000_000, width: 4000, height: 3000 })).toEqual({ compress: true, width: 2000, height: 1500 });
    expect(planImage({ type: "image/jpeg", size: 4_000_000, width: 1500, height: 6000 })).toEqual({ compress: true, width: 500, height: 2000 });
  });
  it("shrinks a small file that is too wide", () => {
    expect(planImage({ type: "image/webp", size: 10_000, width: 4000, height: 100 })).toEqual({ compress: true, width: 2000, height: 50 });
  });
  it("never produces a zero side", () => {
    expect(planImage({ type: "image/png", size: big, width: 20000, height: 2 })).toEqual({ compress: true, width: 2000, height: 1 });
  });
});

describe("limits and sizes", () => {
  it("accepts a big original that will be compressed, but not an absurd one", () => {
    expect(imageProblem({ type: "image/jpeg", size: 10 * 1024 * 1024 }, MAX_INPUT_BYTES)).toBeNull();
    expect(imageProblem({ type: "image/jpeg", size: MAX_INPUT_BYTES + 1 }, MAX_INPUT_BYTES)).not.toBeNull();
  });
  it("formats sizes", () => {
    expect(formatBytes(300)).toBe("1 KB");
    expect(formatBytes(180 * 1024)).toBe("180 KB");
    expect(formatBytes(3.2 * 1024 * 1024)).toBe("3.2 MB");
  });
});
