import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countWords, DOC_WIDE, findInText } from "@/lib/doc-view";

describe("findInText", () => {
  it("finds every place, whatever the case, at the positions of the original text", () => {
    expect(findInText("Docker and docker\nDOCKER", "docker")).toEqual([[0, 6], [11, 17], [18, 24]]);
    expect(findInText("Đường dẫn, đường đi", "đường")).toEqual([[0, 5], [11, 16]]);
  });
  it("takes the query as words, not as a pattern", () => {
    expect(findInText("a.b axb (a.b)", "a.b")).toEqual([[0, 3], [9, 12]]);
    expect(findInText("f(x)", "(x)")).toEqual([[1, 4]]);
  });
  it("matches Vietnamese typed with separate accent marks", () => {
    expect(findInText("tiếng Việt", "Việt".normalize("NFD"))).toEqual([[6, 10]]);
  });
  it("finds nothing for an empty query and stops at the limit", () => {
    expect(findInText("aaa", "  ")).toEqual([]);
    expect(findInText("a a a a", "a", 2)).toEqual([[0, 1], [2, 3]]);
  });
});

describe("countWords", () => {
  it("counts words and numbers, not marks on their own", () => {
    expect(countWords("Ghi chú — 2 dòng\nmới: (ok) • -")).toBe(6);
    expect(countWords("")).toBe(0);
  });
});

describe("the doc view's styles", () => {
  it("apply from the same width as the script's", () => {
    expect(readFileSync("src/components/doc-view/doc-view.css", "utf8")).toContain(`@media screen and ${DOC_WIDE}`);
  });
});
