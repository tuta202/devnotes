import { describe, expect, it } from "vitest";
import { isSaved, parseSaved, toggleSaved } from "@/lib/saved";

describe("saved list", () => {
  it("toggles an article in and out, newest first", () => {
    let list = toggleSaved([], { slug: "a", title: "A", t: 1 });
    list = toggleSaved(list, { slug: "b", title: "B", t: 2 });
    expect(list.map((i) => i.slug)).toEqual(["b", "a"]);
    expect(isSaved(list, "a")).toBe(true);
    list = toggleSaved(list, { slug: "a", title: "A", t: 3 });
    expect(list.map((i) => i.slug)).toEqual(["b"]);
    expect(isSaved(list, "a")).toBe(false);
  });

  it("keeps at most 200", () => {
    let list: ReturnType<typeof toggleSaved> = [];
    for (let i = 0; i < 205; i++) list = toggleSaved(list, { slug: `n${i}`, title: "", t: i });
    expect(list).toHaveLength(200);
    expect(list[0].slug).toBe("n204");
  });

  it("parses what was stored and survives garbage", () => {
    const raw = JSON.stringify([
      { slug: "old", title: "Old", t: 1 },
      { slug: "new", title: "New", t: 5 },
      { slug: "new", title: "dup", t: 9 },
      { slug: "", title: "x", t: 1 },
      { slug: "bad", title: 3, t: 1 },
      null,
    ]);
    expect(parseSaved(raw).map((i) => i.slug)).toEqual(["new", "old"]);
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved("{")).toEqual([]);
    expect(parseSaved('{"a":1}')).toEqual([]);
  });
});
