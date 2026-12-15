import { describe, expect, it } from "vitest";
import { noteToPlainText, parseNote, type Inline } from "@/lib/note-markdown";

const t = (text: string): Inline => ({ type: "text", text });
/** The inline parts of a one-line note. */
const line = (note: string) => {
  const [block] = parseNote(note);
  if (block?.type !== "p") throw new Error("not a paragraph");
  return block.lines[0];
};

describe("parseNote: inline", () => {
  it("reads code, bold, italic and links", () => {
    expect(line("a `x**y` **b** *c* _d_")).toEqual([
      t("a "),
      { type: "code", text: "x**y" },
      t(" "),
      { type: "strong", children: [t("b")] },
      t(" "),
      { type: "em", children: [t("c")] },
      t(" "),
      { type: "em", children: [t("d")] },
    ]);
    expect(line("see [the **docs**](https://x.dev/a_(b)) now")).toEqual([t("see "), { type: "link", href: "https://x.dev/a_(b)", children: [t("the "), { type: "strong", children: [t("docs")] }] }, t(" now")]);
  });

  it("makes a bare address a link and leaves the full stop outside", () => {
    expect(line("đọc https://x.dev/_next/a.")).toEqual([t("đọc "), { type: "link", href: "https://x.dev/_next/a", children: [t("https://x.dev/_next/a")] }, t(".")]);
  });

  it("leaves what only looks like Markdown as it was typed", () => {
    for (const note of ["snake_case_name and __init__", "2*3*4 = 24", "a * b * c", "#not-a-heading", "#", "C# và F#", "<img src=x onerror=alert(1)>", "[x](javascript:alert(1))", "**", "a ` b"]) {
      expect(line(note), note).toEqual([t(note)]);
    }
  });
});

describe("parseNote: blocks", () => {
  it("keeps line breaks, and starts a new paragraph after a blank line", () => {
    expect(parseNote("one\ntwo\n\nthree")).toEqual([
      { type: "p", lines: [[t("one")], [t("two")]] },
      { type: "p", lines: [[t("three")]] },
    ]);
  });

  it("reads headings of any level, also between other lines", () => {
    expect(parseNote("### Khác biệt **thực tế**\n* a\n# Hai ##\nvăn bản")).toEqual([
      { type: "heading", text: [t("Khác biệt "), { type: "strong", children: [t("thực tế")] }] },
      { type: "list", ordered: false, start: 1, items: [[t("a")]] },
      { type: "heading", text: [t("Hai")] },
      { type: "p", lines: [[t("văn bản")]] },
    ]);
    expect(noteToPlainText("## Nhớ\nchạy lại")).toBe("Nhớ\nchạy lại");
  });

  it("reads lists", () => {
    expect(parseNote("Why:\n- a\n* b\n3. c\n4. d")).toEqual([
      { type: "p", lines: [[t("Why:")]] },
      { type: "list", ordered: false, start: 1, items: [[t("a")], [t("b")]] },
      { type: "list", ordered: true, start: 3, items: [[t("c")], [t("d")]] },
    ]);
  });

  it("keeps a fenced block as it is, closed or not", () => {
    expect(parseNote("```sql\nselect **1**;\n\n- x\n```\nafter")).toEqual([
      { type: "code", text: "select **1**;\n\n- x" },
      { type: "p", lines: [[t("after")]] },
    ]);
    expect(parseNote("```\nx")).toEqual([{ type: "code", text: "x" }]);
  });
});

describe("noteToPlainText", () => {
  it("drops the marks", () => {
    expect(noteToPlainText("**Nhớ** chạy `ANALYZE`\n- [docs](https://x.dev)\n\n```\nselect 1;\n```")).toBe("Nhớ chạy ANALYZE\n• docs\nselect 1;");
  });
});
