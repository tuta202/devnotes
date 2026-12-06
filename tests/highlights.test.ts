import { describe, expect, it } from "vitest";
import {
  addHighlight,
  highlightsToMarkdown,
  joinPieces,
  locateHighlight,
  makeHighlight,
  parseHighlight,
  parseHighlightDoc,
  removeHighlights,
  resolveOffset,
} from "@/lib/highlights";

const A = {};
const B = {};

describe("joinPieces / resolveOffset", () => {
  const pieces = [
    { text: "Hello ", block: A },
    { text: "world", block: A },
    { text: "Second paragraph", block: B },
  ];
  const { text, starts } = joinPieces(pieces);
  const lens = pieces.map((p) => p.text.length);

  it("separates blocks with a newline and keeps text inside a block together", () => {
    expect(text).toBe("Hello world\nSecond paragraph");
    expect(starts).toEqual([0, 6, 12]);
  });

  it("maps offsets to pieces", () => {
    expect(resolveOffset(starts, lens, 2, "start")).toEqual({ index: 0, offset: 2 });
    expect(resolveOffset(starts, lens, 6, "start")).toEqual({ index: 1, offset: 0 });
    expect(resolveOffset(starts, lens, 5, "end")).toEqual({ index: 0, offset: 5 });
  });

  it("treats the newline between blocks as the end of one and the start of the next", () => {
    // start on the newline -> beginning of the next block; end just after the newline -> end of the previous block
    expect(resolveOffset(starts, lens, 11, "start")).toEqual({ index: 2, offset: 0 });
    expect(resolveOffset(starts, lens, 12, "end")).toEqual({ index: 1, offset: 5 });
    expect(resolveOffset(starts, lens, text.length, "end")).toEqual({ index: 2, offset: 16 });
    expect(resolveOffset(starts, lens, text.length, "start")).toBeNull();
  });
});

describe("makeHighlight", () => {
  const text = "  The quick brown fox jumps over the lazy dog.  ";

  it("trims whitespace at the edges and records context", () => {
    const h = makeHighlight(text, 0, text.length, 1000)!;
    expect(h.quote).toBe("The quick brown fox jumps over the lazy dog.");
    expect(h.t).toBe(1000);
    const mid = makeHighlight(text, text.indexOf("brown"), text.indexOf("fox") + 3)!;
    expect(mid.quote).toBe("brown fox");
    expect(mid.prefix.endsWith("quick ")).toBe(true);
    expect(mid.suffix.startsWith(" jumps")).toBe(true);
  });

  it("refuses an empty or oversized selection", () => {
    expect(makeHighlight("   ", 0, 3)).toBeNull();
    expect(makeHighlight("abc", 2, 2)).toBeNull();
    expect(makeHighlight("x".repeat(3000), 0, 3000)).toBeNull();
  });

  it("gives different ids", () => {
    expect(makeHighlight("abc", 0, 3)!.id).not.toBe(makeHighlight("abc", 0, 3)!.id);
  });
});

describe("locateHighlight", () => {
  it("finds the quote", () => {
    const text = "alpha beta gamma";
    const h = makeHighlight(text, 6, 10)!;
    expect(locateHighlight(text, h)).toEqual({ start: 6, end: 10 });
  });

  it("uses the surrounding words to pick the right one of several", () => {
    const text = "red apple here. green apple there. blue apple again.";
    const second = text.indexOf("apple", text.indexOf("green"));
    const h = makeHighlight(text, second, second + 5)!;
    expect(locateHighlight(text, h)).toEqual({ start: second, end: second + 5 });
    // still the right one when text before it changed a little
    const edited = "A red apple here. green apple there. blue apple again.";
    const found = locateHighlight(edited, h)!;
    expect(edited.slice(found.start - 6, found.end)).toBe("green apple");
  });

  it("returns null when the passage is gone", () => {
    const h = makeHighlight("alpha beta gamma", 6, 10)!;
    expect(locateHighlight("something else entirely", h)).toBeNull();
  });
});

describe("list handling", () => {
  const h1 = makeHighlight("one two three", 0, 3, 1)!;
  const h2 = makeHighlight("one two three", 4, 7, 2)!;

  it("adds, ignores duplicates and removes", () => {
    let items = addHighlight([], h1);
    items = addHighlight(items, h2);
    expect(items).toHaveLength(2);
    expect(addHighlight(items, { ...h1, id: "other" })).toHaveLength(2);
    expect(removeHighlights(items, [h1.id]).map((x) => x.id)).toEqual([h2.id]);
  });

  it("keeps at most 200, newest last", () => {
    let items: ReturnType<typeof addHighlight> = [];
    for (let i = 0; i < 205; i++) items = addHighlight(items, makeHighlight(`word${i}`, 0, `word${i}`.length, i)!);
    expect(items).toHaveLength(200);
    expect(items[199].quote).toBe("word204");
    expect(items[0].quote).toBe("word5");
  });
});

describe("parseHighlightDoc", () => {
  it("round-trips", () => {
    const h = makeHighlight("one two three", 4, 7, 5)!;
    const doc = parseHighlightDoc(JSON.stringify({ title: "T", items: [h] }));
    expect(doc).toEqual({ title: "T", items: [h] });
  });

  it("survives garbage", () => {
    expect(parseHighlightDoc(null)).toEqual({ title: "", items: [] });
    expect(parseHighlightDoc("not json")).toEqual({ title: "", items: [] });
    expect(parseHighlightDoc("[]")).toEqual({ title: "", items: [] });
    const doc = parseHighlightDoc(JSON.stringify({ title: 3, items: [1, null, { id: "a", quote: "  ", prefix: "", suffix: "", t: 1 }, { id: "b", quote: "ok", prefix: "", suffix: "", t: 1 }, { id: "b", quote: "dup", prefix: "", suffix: "", t: 1 }] }));
    expect(doc.title).toBe("");
    expect(doc.items.map((i) => i.quote)).toEqual(["ok"]);
  });
});

describe("highlightsToMarkdown", () => {
  it("writes each quote as a blockquote, multi-paragraph quotes line by line", () => {
    const md = highlightsToMarkdown("My note", "my-note", [
      { id: "1", quote: "first", prefix: "", suffix: "", t: 1 },
      { id: "2", quote: "line a\nline b", prefix: "", suffix: "", t: 2 },
    ]);
    expect(md).toBe("## My note\n\n> first\n\n> line a\n> line b\n");
  });
});

describe("parseHighlight (one highlight from somewhere untrusted)", () => {
  const good = { id: "a1", quote: "hello", prefix: "say ", suffix: " now", t: 1 };
  it("accepts a well-formed highlight and drops unknown fields", () => {
    expect(parseHighlight({ ...good, evil: "x" })).toEqual(good);
  });
  it("refuses anything else", () => {
    for (const bad of [null, "x", 5, [], {}, { ...good, quote: "   " }, { ...good, id: "" }, { ...good, t: "1" }, { ...good, t: NaN }, { ...good, prefix: "x".repeat(65) }, { ...good, quote: "q".repeat(2001) }]) {
      expect(parseHighlight(bad)).toBeNull();
    }
  });
});
