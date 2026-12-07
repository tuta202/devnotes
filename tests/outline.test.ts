import { describe, expect, it } from "vitest";
import { extractOutline, outlineProblems, outlineStats } from "@/lib/outline";

describe("extractOutline", () => {
  it("lists the headings of every level, in order", () => {
    const o = extractOutline("# One\n\ntext\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six");
    expect(o.map((h) => [h.level, h.text])).toEqual([[1, "One"], [2, "Two"], [3, "Three"], [4, "Four"], [5, "Five"], [6, "Six"]]);
  });

  it("does not take #hashtags, seven hashes or lines in code for headings", () => {
    const md = "#hashtag\n\n####### seven\n\n```bash\n# a comment\n## still code\n```\n\n~~~\n# in tildes\n~~~\n\n## Real";
    expect(extractOutline(md).map((h) => h.text)).toEqual(["Real"]);
  });

  it("keeps reading headings after a code block ends, and a longer fence is not closed by a shorter one", () => {
    const md = "````md\n```\n# inside\n```\n````\n\n## After";
    expect(extractOutline(md).map((h) => h.text)).toEqual(["After"]);
  });

  it("flags a heading that goes more than one level deeper, never the first, never a step back up", () => {
    const o = extractOutline("#### Starts deep\n\n## Back up\n\n#### Skips\n\n### Fine\n\n###### Skips again");
    expect(o.map((h) => h.skips)).toEqual([false, false, true, false, true]);
  });

  it("reads closing hashes, indentation, Windows line endings and emphasis", () => {
    const o = extractOutline("## **Bold** and `code` ##\r\n\r\n   ### [A link](https://x.test) here\r\n");
    expect(o.map((h) => h.text)).toEqual(["Bold and code", "A link here"]);
    expect(o.map((h) => h.level)).toEqual([2, 3]);
  });

  it("skips an empty heading and cuts a very long one", () => {
    expect(extractOutline("##\n\n## \n")).toEqual([]);
    const long = extractOutline(`## ${"word ".repeat(100)}`)[0].text;
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long.endsWith("…")).toBe(true);
  });

  it("gives nothing for a note without headings", () => {
    expect(extractOutline("just text\n\n- a list")).toEqual([]);
    expect(extractOutline("")).toEqual([]);
  });
});

describe("outlineStats / outlineProblems", () => {
  it("counts headings, single # headings and skipped levels", () => {
    const s = outlineStats(extractOutline("# A\n\n#### B\n\n## C\n\n###### D"));
    expect(s).toEqual({ count: 4, h1: 1, skips: 2 });
  });

  it("says nothing is wrong for a tidy outline", () => {
    expect(outlineProblems(outlineStats(extractOutline("## A\n\n### B\n\n### C\n\n## D")))).toEqual([]);
    expect(outlineProblems(outlineStats([]))).toEqual([]);
  });

  it("says what is wrong, in words, with the right plural", () => {
    expect(outlineProblems({ count: 3, h1: 1, skips: 1 })).toEqual(["1 heading skips a level", "1 heading uses a single #"]);
    expect(outlineProblems({ count: 9, h1: 0, skips: 3 })).toEqual(["3 headings skip a level"]);
    expect(outlineProblems({ count: 9, h1: 2, skips: 0 })).toEqual(["2 headings use a single #"]);
  });
});
