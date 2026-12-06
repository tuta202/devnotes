import { describe, expect, it } from "vitest";
import { MAX_BULK, chunk, mergeTags, parseNoteIds } from "@/lib/bulk";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("parseNoteIds", () => {
  it("accepts a list of ids and drops repeats", () => {
    expect(parseNoteIds([id(1), id(2), id(1)])).toEqual([id(1), id(2)]);
  });
  it("treats upper and lower case as the same id", () => {
    expect(parseNoteIds([id(1).toUpperCase(), id(1)])).toEqual([id(1)]);
  });
  it("turns away anything that is not a list of post ids", () => {
    for (const bad of [undefined, null, "x", {}, [], [1], ["nope"], [id(1), "x"], [id(1), null], [`${id(1)}'`], ["1 or 1=1"]]) expect(parseNoteIds(bad)).toBeNull();
  });
  it("takes at most MAX_BULK different posts", () => {
    const many = Array.from({ length: MAX_BULK }, (_, i) => id(i));
    expect(parseNoteIds(many)).toHaveLength(MAX_BULK);
    expect(parseNoteIds([...many, id(MAX_BULK)])).toBeNull();
  });
  it("does not look through a huge list at all", () => {
    expect(parseNoteIds(Array(MAX_BULK * 2 + 1).fill(id(1)))).toBeNull();
  });
});

describe("chunk", () => {
  it("splits into parts of at most the size", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});

describe("mergeTags", () => {
  it("adds the new tags after the ones the post has, without repeats", () => {
    expect(mergeTags(["a", "b"], ["b", "c"], "add", 10)).toEqual(["a", "b", "c"]);
  });
  it("leaves a post alone when the result would be over the limit", () => {
    expect(mergeTags(["a", "b"], ["c", "d"], "add", 3)).toBeNull();
    expect(mergeTags(["a", "b"], ["c"], "add", 3)).toEqual(["a", "b", "c"]);
  });
  it("removes only the tags it is told to", () => {
    expect(mergeTags(["a", "b", "c"], ["b", "x"], "remove", 10)).toEqual(["a", "c"]);
    expect(mergeTags([], ["a"], "remove", 10)).toEqual([]);
  });
});
