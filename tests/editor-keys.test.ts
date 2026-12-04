import { describe, expect, it } from "vitest";
import { acceptWiki, backspacePair, calloutEdit, continueList, countWords, diagramEdit, filterNotes, indentLines, linkEdit, pasteUrlOverSelection, tableEdit, typeChar, wikiQuery } from "@/lib/editor-keys";

/** "a|b" → text "ab", caret 1; "a[b]c" is not used: selections are given as numbers. */
const at = (marked: string) => ({ v: marked.replace("|", ""), c: marked.indexOf("|") });
const show = (e: { value: string; start: number; end: number } | null) => (e ? e.value.slice(0, e.start) + (e.start === e.end ? "|" : "[") + e.value.slice(e.start, e.end) + (e.start === e.end ? "" : "]") + e.value.slice(e.end) : null);

describe("continueList", () => {
  const press = (marked: string) => {
    const { v, c } = at(marked);
    return show(continueList(v, c, c));
  };
  it("continues bullets, numbers and checkboxes", () => {
    expect(press("- one|")).toBe("- one\n- |");
    expect(press("* one|")).toBe("* one\n* |");
    expect(press("3. three|")).toBe("3. three\n4. |");
    expect(press("2) two|")).toBe("2) two\n3) |");
    expect(press("- [x] done|")).toBe("- [x] done\n- [ ] |");
    expect(press("  - nested|")).toBe("  - nested\n  - |");
  });
  it("continues a quote", () => {
    expect(press("> said|")).toBe("> said\n> |");
    expect(press("> > deep|")).toBe("> > deep\n> > |");
  });
  it("moves the rest of the line to the new item", () => {
    expect(press("- one| two")).toBe("- one\n- | two");
  });
  it("ends the list on an empty item", () => {
    expect(press("text\n- |")).toBe("text\n|");
    expect(press("1. a\n2. |")).toBe("1. a\n|");
    expect(press("> |")).toBe("|");
  });
  it("steps one level out from an empty nested item", () => {
    expect(press("- a\n  - |")).toBe("- a\n- |");
  });
  it("leaves everything else to the browser", () => {
    expect(press("plain text|")).toBeNull();
    expect(press("---|")).toBeNull();
    expect(press("|- item")).toBeNull(); // caret before the marker
    expect(press("```\n- in code|\n```")).toBeNull();
    expect(continueList("- a", 0, 3)).toBeNull(); // a selection
  });
});

describe("indentLines", () => {
  it("indents and outdents a list item", () => {
    expect(show(indentLines("- a", 3, 3, false))).toBe("  - a|");
    expect(show(indentLines("  - a", 5, 5, true))).toBe("- a|");
  });
  it("indents every selected line", () => {
    const e = indentLines("a\nb\nc", 0, 5, false)!;
    expect(e.value).toBe("  a\n  b\n  c");
    expect(e.end).toBe(5 + 6);
  });
  it("outdents tabs and single spaces, and leaves lines with nothing to remove", () => {
    expect(indentLines("\tx\n y\nz", 0, 7, true)!.value).toBe("x\ny\nz");
    expect(indentLines("a\nb", 0, 3, true)).toBeNull();
  });
  it("keeps Tab for moving focus outside lists and multi-line selections", () => {
    expect(indentLines("plain", 2, 2, false)).toBeNull();
    expect(indentLines("plain", 0, 3, false)).toBeNull();
  });
});

describe("typeChar", () => {
  const type = (marked: string, key: string) => {
    const { v, c } = at(marked);
    return show(typeChar(v, c, c, key));
  };
  it("pairs brackets, backticks and quotes", () => {
    expect(type("|", "(")).toBe("(|)");
    expect(type("a |", "[")).toBe("a [|]");
    expect(type("|", "`")).toBe("`|`");
    expect(type("say |", '"')).toBe('say "|"');
    expect(type("[|]", "[")).toBe("[[|]]");
  });
  it("steps over a closer that is already there", () => {
    expect(type("(a|)", ")")).toBe("(a)|");
    expect(type("`a|`", "`")).toBe("`a`|");
  });
  it("does not pair in front of a word, after a letter, or for a code fence", () => {
    expect(type("|word", "(")).toBeNull();
    expect(type("it|", '"')).toBeNull();
    expect(type("``|", "`")).toBeNull();
  });
  it("leaves apostrophes, dollar signs, asterisks and plain letters alone", () => {
    for (const k of ["'", "$", "*", "_", "a", ")"]) expect(type("x |", k)).toBeNull();
  });
  it("wraps a selection", () => {
    expect(show(typeChar("word", 0, 4, "*"))).toBe("*[word]*");
    expect(show(typeChar("word", 0, 4, "`"))).toBe("`[word]`");
    expect(show(typeChar("a+b", 0, 3, "$"))).toBe("$[a+b]$");
    expect(show(typeChar("word", 0, 4, "("))).toBe("([word])");
    expect(typeChar("word", 0, 4, "a")).toBeNull();
  });
  it("ignores keys that are not one character", () => {
    expect(typeChar("x", 1, 1, "Enter")).toBeNull();
  });
});

describe("backspacePair", () => {
  it("removes an empty pair, and only that", () => {
    expect(show(backspacePair("a()b", 2, 2))).toBe("a|b");
    expect(show(backspacePair("``", 1, 1))).toBe("|");
    expect(backspacePair("(a)", 2, 2)).toBeNull();
    expect(backspacePair("ab", 1, 1)).toBeNull();
    expect(backspacePair("()", 0, 0)).toBeNull();
  });
});

describe("links", () => {
  it("wraps the selection and selects the url placeholder", () => {
    const e = linkEdit("see docs now", 4, 8);
    expect(e.value).toBe("see [docs](url) now");
    expect(e.value.slice(e.start, e.end)).toBe("url");
    expect(linkEdit("", 0, 0).value).toBe("[text](url)");
  });
  it("uses a selected address as the target", () => {
    const e = linkEdit("go https://a.dev/x ok", 3, 18);
    expect(e.value).toBe("go [link text](https://a.dev/x) ok");
    expect(e.value.slice(e.start, e.end)).toBe("link text");
  });
  it("pasting an address over selected text makes a link", () => {
    expect(show(pasteUrlOverSelection("read the docs", 9, 13, " https://a.dev/d\n"))).toBe("read the [docs](https://a.dev/d)|");
    expect(pasteUrlOverSelection("read", 4, 4, "https://a.dev")).toBeNull(); // nothing selected
    expect(pasteUrlOverSelection("read", 0, 4, "not a url")).toBeNull();
    expect(pasteUrlOverSelection("a\nb", 0, 3, "https://a.dev")).toBeNull();
  });
});

describe("[[ links to notes", () => {
  const index = [
    { slug: "docker-networking", title: "Docker networking" },
    { slug: "ecs-basics", title: "ECS cơ bản" },
    { slug: "weird", title: "A | B" },
    { slug: "docker-compose", title: "Docker Compose" },
  ];
  it("finds what was typed after [[", () => {
    expect(wikiQuery("see [[dock", 10)).toEqual({ from: 6, query: "dock" });
    expect(wikiQuery("[[", 2)).toEqual({ from: 2, query: "" });
    expect(wikiQuery("see [[a]] and ", 14)).toBeNull();
    expect(wikiQuery("[[a|b", 5)).toBeNull();
    expect(wikiQuery("[[x\nnext line", 13)).toBeNull();
    expect(wikiQuery("no link", 7)).toBeNull();
  });
  it("filters ignoring accents and case, prefix matches first", () => {
    expect(filterNotes(index, "co ban").map((n) => n.slug)).toEqual(["ecs-basics"]);
    expect(filterNotes(index, "DOCKER").map((n) => n.slug)).toEqual(["docker-compose", "docker-networking"]);
    expect(filterNotes(index, "net").map((n) => n.slug)).toEqual(["docker-networking"]);
    expect(filterNotes(index, "").length).toBe(4);
    expect(filterNotes(index, "", 2).length).toBe(2);
    expect(filterNotes(index, "zzz")).toEqual([]);
  });
  it("completes the title and closes the link", () => {
    const { v, c } = at("see [[dock|");
    expect(show(acceptWiki(v, c, 6, index[0]))).toBe("see [[Docker networking]]|");
  });
  it("reuses a closing ]] that is already there, and falls back to the address for a title that would break the link", () => {
    expect(show(acceptWiki("[[do]] tail", 4, 2, index[0]))).toBe("[[Docker networking]]| tail");
    expect(show(acceptWiki("[[", 2, 2, index[2]))).toBe("[[weird]]|");
  });
});

describe("blocks and counting", () => {
  it("inserts a table, a callout and a diagram on their own lines", () => {
    expect(tableEdit("", 0, 0).value).toBe("| Column 1 | Column 2 |\n| --- | --- |\n| Cell | Cell |\n");
    const t = tableEdit("text", 4, 4);
    expect(t.value.startsWith("text\n| Column 1")).toBe(true);
    expect(t.value.slice(t.start, t.end)).toBe("Column 1");

    const c = calloutEdit("a b", 2, 3);
    expect(c.value).toBe("a \n> [!NOTE]\n> b\n");
    expect(c.value.slice(c.start, c.end)).toBe("NOTE");
    expect(calloutEdit("", 0, 0).value).toBe("> [!NOTE]\n> Text\n");
    expect(calloutEdit("x\ny", 0, 3).value).toBe("> [!NOTE]\n> x\n> y\n");

    const d = diagramEdit("", 0, 0);
    expect(d.value).toBe("```mermaid\ngraph TD\n  A[Start] --> B[End]\n```\n");
    expect(d.value.slice(d.start, d.end)).toBe("graph TD\n  A[Start] --> B[End]");
    expect(diagramEdit("A-->B", 0, 5).value).toBe("```mermaid\nA-->B\n```\n");
  });
  it("counts words", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  một hai\nba  ")).toBe(3);
  });
});
