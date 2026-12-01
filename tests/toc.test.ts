import { describe, expect, it } from "vitest";
import { extractToc } from "@/lib/toc";

describe("extractToc", () => {
  it("lists ## and ### headings with github-style ids", () => {
    const toc = extractToc("# Title\n\n## Cài đặt\n\ntext\n\n### Bước 1\n\n## Cài đặt\n");
    expect(toc.map((t) => [t.level, t.text, t.id])).toEqual([
      [2, "Cài đặt", "cài-đặt"],
      [3, "Bước 1", "bước-1"],
      [2, "Cài đặt", "cài-đặt-1"],
    ]);
  });
  it("ignores headings inside code fences", () => {
    const toc = extractToc("## Real\n\n```bash\n## not a heading\n```\n\n~~~\n## nor this\n~~~\n## Also real");
    expect(toc.map((t) => t.text)).toEqual(["Real", "Also real"]);
  });
  it("strips inline formatting from the text", () => {
    expect(extractToc("## Dùng `npm` và [docs](http://x)")[0].text).toBe("Dùng npm và docs");
  });
});
