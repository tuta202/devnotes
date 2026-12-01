import { describe, expect, it } from "vitest";
import { altFromFileName, imageProblem, typeForExt } from "@/lib/images";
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
