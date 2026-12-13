import { describe, expect, it } from "vitest";
import {
  addHighlight,
  cleanNote,
  countHighlights,
  findHighlight,
  keepMost,
  joinPieces,
  makeHighlight,
  nextGeneration,
  parseHighlight,
  parseHighlightDoc,
  removeHighlights,
  resolveOffset,
  trackLost,
  snapToWords,
  withNote,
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

const spot = (text: string, h: Parameters<typeof findHighlight>[1]) => {
  const f = findHighlight(text, h);
  return f && { start: f.start, end: f.end };
};

describe("findHighlight: the quote itself", () => {
  it("finds the quote", () => {
    const text = "alpha beta gamma";
    const h = makeHighlight(text, 6, 10)!;
    expect(spot(text, h)).toEqual({ start: 6, end: 10 });
  });

  it("uses the surrounding words to pick the right one of several", () => {
    const text = "red apple here. green apple there. blue apple again.";
    const second = text.indexOf("apple", text.indexOf("green"));
    const h = makeHighlight(text, second, second + 5)!;
    expect(spot(text, h)).toEqual({ start: second, end: second + 5 });
    // still the right one when text before it changed a little
    const edited = "A red apple here. green apple there. blue apple again.";
    const found = spot(edited, h)!;
    expect(edited.slice(found.start - 6, found.end)).toBe("green apple");
  });

  it("returns null when the passage is gone", () => {
    const h = makeHighlight("alpha beta gamma", 6, 10)!;
    expect(spot("something else entirely", h)).toBeNull();
  });
});

describe("findHighlight: the same words in several places", () => {
  const q = "Restart the service after changing the config.";
  const sections = (redis = `Edit redis.conf. ${q} Done.`) => `## Nginx\nEdit nginx.conf. ${q} Done.\n\n## Redis\n${redis}\n\n## Postgres\nEdit pg.conf. ${q} Done.`;
  const nth = (text: string, n: number) => {
    let i = -1;
    for (let k = 0; k <= n; k++) i = text.indexOf(q, i + 1);
    return i;
  };

  it("highlights only the copy that was chosen, not every copy", () => {
    const t = sections();
    const h = makeHighlight(t, nth(t, 1), nth(t, 1) + q.length)!;
    expect(h.n).toBe(1);
    expect(spot(t, h)).toEqual({ start: nth(t, 1), end: nth(t, 1) + q.length });
  });

  it("still finds the chosen copy when text around it was edited", () => {
    const t = sections();
    const h = makeHighlight(t, nth(t, 1), nth(t, 1) + q.length)!;
    const edited = t.replace("Edit redis.conf.", "Edit the redis.conf file.");
    const found = spot(edited, h)!;
    expect(edited.slice(found.start - 30, found.start)).toContain("redis.conf");
    expect(edited.slice(found.start, found.end)).toBe(q);
  });

  it("does not hand the highlight to another copy when the chosen copy is deleted", () => {
    const t = sections();
    const h = makeHighlight(t, nth(t, 1), nth(t, 1) + q.length)!;
    expect(findHighlight(sections("Edit redis.conf. Done."), h)).toBeNull();
  });

  it("follows the chosen copy when it was reworded while another copy stays as it was", () => {
    const t = sections();
    const h = makeHighlight(t, nth(t, 1), nth(t, 1) + q.length)!;
    const edited = sections(`Edit redis.conf. Restart the service after changing the settings. Done.`);
    const found = findHighlight(edited, h)!;
    expect(found.moved).toBe(true);
    expect(edited.slice(found.start, found.end)).toBe("Restart the service after changing the settings.");
  });

  it("tells copies with exactly the same surroundings apart by their number", () => {
    const row = `| ${q} |`;
    const t = [row, row, row, row].join("\n");
    const at = (n: number) => {
      let i = -1;
      for (let k = 0; k <= n; k++) i = t.indexOf(q, i + 1);
      return i;
    };
    let items: ReturnType<typeof makeHighlight>[] = [];
    for (const n of [0, 1, 2, 3]) items = [...items, makeHighlight(t, at(n), at(n) + q.length, n + 1)!];
    expect(items.map((h) => h!.n)).toEqual([0, 1, 2, 3]);
    let kept: NonNullable<(typeof items)[number]>[] = [];
    for (const h of items) kept = addHighlight(kept, h!);
    expect(kept).toHaveLength(4);
    expect(kept.map((h) => spot(t, h)!.start)).toEqual([0, 1, 2, 3].map(at));
  });

  it("keeps the old rule for a highlight made before copies were numbered", () => {
    const old = { id: "o", quote: "same", prefix: "| ", suffix: " |", t: 1 };
    expect(addHighlight([old], { ...old, id: "n", n: 1 })).toHaveLength(1);
    expect(addHighlight([{ ...old, n: 0 }], { ...old, id: "n", n: 1 })).toHaveLength(2);
    expect(addHighlight([{ ...old, n: 1 }], { ...old, id: "n", n: 1 })).toHaveLength(1);
  });

  it("still finds a unique passage that was moved elsewhere", () => {
    const t = "Intro text here.\nBridge has no DNS so names fail.\nOther text.";
    const h = makeHighlight(t, t.indexOf("Bridge"), t.indexOf("fail.") + 5)!;
    const moved = "Intro text here.\nOther text.\nBridge has no DNS so names fail.";
    expect(spot(moved, h)).toEqual({ start: moved.indexOf("Bridge"), end: moved.indexOf("fail.") + 5 });
  });
});

describe("occurrence number and generations", () => {
  it("is kept by parseHighlight when it is a whole number from 0 to 9999, dropped otherwise", () => {
    const base = { id: "a", quote: "q", prefix: "", suffix: "", t: 1 };
    expect(parseHighlight({ ...base, n: 3 })?.n).toBe(3);
    for (const n of [-1, 10000, 1.5, "2", null, Infinity]) expect(parseHighlight({ ...base, n })).toEqual(base);
  });

  it("gives the same new id on every device, counting up", () => {
    expect(nextGeneration("abc123")).toBe("abc123~1");
    expect(nextGeneration("abc123~1")).toBe("abc123~2");
    expect(nextGeneration("abc123~998")).toBe("abc123~999");
    expect(nextGeneration("abc123~999")).toBeNull();
    expect(nextGeneration("x".repeat(40))).toBeNull();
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

describe("snapToWords / makeHighlight", () => {
  const text = "Containers cannot reach each other by name.";
  it("takes a word cut in two whole, at either end", () => {
    const start = text.indexOf("ntainers");
    const end = text.indexOf("other") + 2;
    expect(text.slice(...Object.values(snapToWords(text, start, end)) as [number, number])).toBe("Containers cannot reach each other");
  });
  it("leaves a selection that already ends on word edges alone", () => {
    const start = text.indexOf("cannot");
    expect(snapToWords(text, start, start + "cannot".length)).toEqual({ start, end: start + 6 });
  });
  it("works with Vietnamese letters", () => {
    const vi = "Mạng bridge không có DNS nội bộ.";
    const h = makeHighlight(vi, vi.indexOf("ông có"), vi.indexOf("DNS") + 2)!;
    expect(h.quote).toBe("không có DNS");
  });
  it("cuts Chinese and Japanese by words, not by the whole run of characters", () => {
    const zh = "我们今天学习网络桥接和容器的名字解析。";
    const h = makeHighlight(zh, zh.indexOf("天学"), zh.indexOf("天学") + 2)!;
    expect(h.quote.length).toBeLessThan(zh.length / 2);
    expect(h.quote).toContain("天学");
  });
  it("does not widen a selection that already stops on a word edge", () => {
    const t = "alpha beta gamma";
    expect(snapToWords(t, 6, 10)).toEqual({ start: 6, end: 10 });
  });
  it("trims spaces before widening", () => {
    const h = makeHighlight(text, text.indexOf(" each ot"), text.indexOf("other") + 2)!;
    expect(h.quote).toBe("each other");
  });
});

describe("findHighlight", () => {
  const text = "Bridge is the default network. Containers on the default bridge cannot reach each other by name, because it has no DNS.";
  const start = text.indexOf("the default bridge");
  const h = makeHighlight(text, start, text.indexOf(" by name"))!;

  it("finds an unchanged passage exactly", () => {
    expect(findHighlight(text, h)).toEqual({ start, end: start + h.quote.length, moved: false });
  });

  it("finds a passage where a word was changed", () => {
    const edited = text.replace("cannot reach", "cannot find");
    const found = findHighlight(edited, h)!;
    expect(found.moved).toBe(true);
    expect(edited.slice(found.start, found.end)).toBe("the default bridge cannot find each other");
  });

  it("finds a passage whose first words were rewritten, from the words around it", () => {
    const edited = text.replace("the default bridge cannot", "a plain bridge can't");
    const found = findHighlight(edited, h)!;
    expect(found).not.toBeNull();
    expect(edited.slice(found.start, found.end)).toBe("a plain bridge can't reach each other");
  });

  it("gives up when the passage was rewritten completely", () => {
    const edited = text.replace("the default bridge cannot reach each other", "networks made by hand are a different story");
    expect(findHighlight(edited, h)).toBeNull();
  });

  it("does not guess for short quotes", () => {
    const list = "set the value, get the value, put the value, let the value";
    const short = makeHighlight(list, list.indexOf("put"), list.indexOf("put") + "put the value".length)!;
    expect(findHighlight(list.replace("put the value, ", ""), short)).toBeNull();
  });

  it("does not move a deleted list item's highlight to the item next to it", () => {
    const steps = "Step one: install the package with npm.\nStep two: install the package with pip.\nStep three: install the package with cargo.";
    const two = makeHighlight(steps, steps.indexOf("Step two"), steps.indexOf("pip.") + 4)!;
    expect(findHighlight(steps.replace("Step two: install the package with pip.\n", ""), two)).toBeNull();
    const reworded = steps.replace("with pip", "using pip");
    const found = findHighlight(reworded, two)!;
    expect(reworded.slice(found.start, found.end)).toBe("Step two: install the package using pip.");
  });

  it("does not move a deleted command's highlight to the same command next to it", () => {
    const cmds = "Run docker network create mynet to make a bridge. Run docker network create other to make a bridge. Done.";
    const first = makeHighlight(cmds, 0, cmds.indexOf(" Run docker network create other"))!;
    expect(findHighlight(cmds.replace("Run docker network create mynet to make a bridge. ", ""), first)).toBeNull();
  });

  it("follows a passage whose last word changed (a negation removed)", () => {
    const t = "The host network has no isolation and ports are not mapped at all.";
    const hl = makeHighlight(t, t.indexOf("has no"), t.indexOf(" at all"))!;
    const edited = t.replace("are not mapped", "are mapped");
    const found = findHighlight(edited, hl)!;
    expect(edited.slice(found.start, found.end)).toBe("has no isolation and ports are mapped");
  });
});

describe("trackLost (highlights whose passage has been gone for 30 days)", () => {
  const DAY = 86_400_000;
  const items = ["a", "b", "c"].map((id, i) => ({ id, quote: "q", prefix: "", suffix: "", t: i }));
  const t0 = 1_000_000 * DAY;

  it("starts counting the first time a highlight is missing, and lets none go yet", () => {
    const r = trackLost({}, items, new Set(["a"]), t0);
    expect(r).toEqual({ since: { b: t0, c: t0 }, forget: [] });
  });

  it("keeps the first day while it stays missing, and forgets it after 30 days", () => {
    const since = { b: t0, c: t0 };
    expect(trackLost(since, items, new Set(["a"]), t0 + 29 * DAY).forget).toEqual([]);
    const r = trackLost(since, items, new Set(["a"]), t0 + 30 * DAY);
    expect(r.forget).toEqual(["b", "c"]);
    expect(r.since).toEqual({});
  });

  it("starts over for a highlight that is found again", () => {
    const r = trackLost({ b: t0, c: t0 }, items, new Set(["a", "b"]), t0 + 40 * DAY);
    expect(r.forget).toEqual(["c"]);
    expect(r.since).toEqual({});
    expect(trackLost(r.since, items, new Set(["a", "c"]), t0 + 41 * DAY).since).toEqual({ b: t0 + 41 * DAY });
  });

  it("forgets what is no longer a highlight, and does not trust a date in the future", () => {
    expect(trackLost({ gone: t0 }, items, new Set(["a", "b", "c"]), t0).since).toEqual({});
    expect(trackLost({ b: t0 + 99 * DAY }, items, new Set(["a", "c"]), t0).forget).toEqual([]);
  });
});

describe("notes on highlights", () => {
  const base = { id: "a", quote: "q", prefix: "", suffix: "", t: 1 };

  it("cleanNote trims, allows 1,000 characters and refuses more or anything that is not text", () => {
    expect(cleanNote("  a term\n")).toBe("a term");
    expect(cleanNote("   ")).toBe("");
    expect(cleanNote("x".repeat(1000))).toBe("x".repeat(1000));
    expect(cleanNote("x".repeat(1001))).toBeNull();
    for (const v of [1, null, undefined, {}, []]) expect(cleanNote(v)).toBeNull();
  });

  it("countHighlights counts all highlights and the ones with a note", () => {
    expect(countHighlights([])).toEqual({ total: 0, noted: 0 });
    expect(countHighlights([base, { ...base, id: "b", note: "x" }, { ...base, id: "c", note: "y" }])).toEqual({ total: 3, noted: 2 });
  });

  it("parseHighlight keeps a note (trimmed), leaves a blank one out, and refuses a bad one", () => {
    expect(parseHighlight({ ...base, note: " what it means " })).toEqual({ ...base, note: "what it means" });
    expect(parseHighlight({ ...base, note: "   " })).toEqual(base);
    expect(parseHighlight({ ...base, note: null })).toEqual(base);
    expect(parseHighlight({ ...base, note: 5 })).toBeNull();
    expect(parseHighlight({ ...base, note: "x".repeat(1001) })).toBeNull();
  });

  it("a note survives the stored copy (parseHighlightDoc)", () => {
    const doc = parseHighlightDoc(JSON.stringify({ title: "T", items: [{ ...base, note: "n" }] }));
    expect(doc.items[0].note).toBe("n");
  });

  it("withNote sets, changes and removes the note of one highlight only", () => {
    const list = [base, { ...base, id: "b", quote: "r" }];
    const set = withNote(list, "a", "hello");
    expect(set[0].note).toBe("hello");
    expect(set[1]).toBe(list[1]);
    expect(withNote(set, "a", "other")[0].note).toBe("other");
    expect("note" in withNote(set, "a", null)[0]).toBe(false);
    expect(withNote(list, "zzz", "x")).toEqual(list);
  });

  it("past 200 the oldest highlight without a note goes first, and the order stays", () => {
    const items = Array.from({ length: 200 }, (_, i) => ({ ...base, id: `h${i}`, quote: `q${i}`, t: i, ...(i === 0 ? { note: "keep me" } : {}) }));
    const after = addHighlight(items, { ...base, id: "new", quote: "new", t: 999 });
    expect(after).toHaveLength(200);
    expect(after[0].id).toBe("h0");
    expect(after.some((h) => h.id === "h1")).toBe(false);
    expect(after.at(-1)?.id).toBe("new");
    expect(after.map((h) => h.id)).toEqual(["h0", ...Array.from({ length: 198 }, (_, i) => `h${i + 2}`), "new"]);
  });

  it("when every highlight has a note the oldest goes, as before", () => {
    const items = Array.from({ length: 201 }, (_, i) => ({ ...base, id: `h${i}`, quote: `q${i}`, t: i, note: "n" }));
    const kept = keepMost(items);
    expect(kept).toHaveLength(200);
    expect(kept[0].id).toBe("h1");
  });

  it("trackLost never lets go of a highlight that has a note", () => {
    const DAY = 86_400_000;
    const items = [{ ...base, id: "plain" }, { ...base, id: "noted", note: "x" }];
    const r = trackLost({ plain: 0, noted: 0 }, items, new Set(), 90 * DAY);
    expect(r.forget).toEqual(["plain"]);
    expect(r.since).toEqual({});
  });
});
