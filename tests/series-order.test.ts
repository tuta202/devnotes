import { describe, expect, it } from "vitest";
import { MAX_SERIES_POSTS, SERIES_ERRORS, appendPositions, moveItem, parseOrderInput, parseSeriesName, sameOrder, seriesErrorMessage } from "../src/lib/series-order";

const ID = (n: number) => `aaaaaaaa-0000-0000-0000-${String(n).padStart(12, "0")}`;

describe("moveItem", () => {
  const abcd = ["a", "b", "c", "d"];
  it("moves an item down, up and to the ends", () => {
    expect(moveItem(abcd, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(abcd, 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(moveItem(abcd, 0, 3)).toEqual(["b", "c", "d", "a"]);
    expect(moveItem(abcd, 3, 0)).toEqual(["d", "a", "b", "c"]);
  });
  it("swaps neighbours", () => {
    expect(moveItem(abcd, 1, 2)).toEqual(["a", "c", "b", "d"]);
    expect(moveItem(abcd, 2, 1)).toEqual(["a", "c", "b", "d"]);
  });
  it("never changes the list it was given", () => {
    const original = [...abcd];
    moveItem(abcd, 0, 3);
    expect(abcd).toEqual(original);
  });
  it("copes with the same place, an empty list and indexes outside the list", () => {
    expect(moveItem(abcd, 2, 2)).toEqual(abcd);
    expect(moveItem([], 0, 1)).toEqual([]);
    expect(moveItem(abcd, -5, 99)).toEqual(["b", "c", "d", "a"]);
  });
  it("keeps every item exactly once", () => {
    const moved = moveItem(abcd, 1, 3);
    expect([...moved].sort()).toEqual(abcd);
  });
});

describe("sameOrder", () => {
  const list = (...ids: string[]) => ids.map((id) => ({ id }));
  it("compares ids in order", () => {
    expect(sameOrder(list("a", "b"), list("a", "b"))).toBe(true);
    expect(sameOrder(list("a", "b"), list("b", "a"))).toBe(false);
    expect(sameOrder(list("a"), list("a", "b"))).toBe(false);
    expect(sameOrder([], [])).toBe(true);
  });
});

describe("parseOrderInput", () => {
  it("accepts a series slug and a list of different ids, and lower-cases them", () => {
    const r = parseOrderInput("learn-kubernetes", [ID(1), ID(2).toUpperCase()]);
    expect(r).toEqual({ ok: true, slug: "learn-kubernetes", ids: [ID(1), ID(2)] });
  });
  it("refuses a bad slug", () => {
    for (const slug of ["", "Has Space", "UPPER", "-lead", "a--b", 5, null, undefined, "x".repeat(101)]) {
      expect(parseOrderInput(slug, [ID(1)]).ok).toBe(false);
    }
  });
  it("refuses a list that is empty, too long, repeated, not an array or holds a non-id", () => {
    expect(parseOrderInput("s", []).ok).toBe(false);
    expect(parseOrderInput("s", Array.from({ length: MAX_SERIES_POSTS + 1 }, (_, i) => ID(i + 1))).ok).toBe(false);
    expect(parseOrderInput("s", [ID(1), ID(1)]).ok).toBe(false);
    expect(parseOrderInput("s", [ID(1), ID(1).toUpperCase()]).ok).toBe(false);
    expect(parseOrderInput("s", "not an array").ok).toBe(false);
    expect(parseOrderInput("s", [ID(1), "nope"]).ok).toBe(false);
    expect(parseOrderInput("s", [ID(1), 7]).ok).toBe(false);
  });
  it("accepts exactly the largest series", () => {
    expect(parseOrderInput("s", Array.from({ length: MAX_SERIES_POSTS }, (_, i) => ID(i + 1))).ok).toBe(true);
  });
});

describe("seriesErrorMessage", () => {
  it("maps the database messages to fixed sentences", () => {
    expect(seriesErrorMessage("the series has changed")).toBe(SERIES_ERRORS.changed);
    expect(seriesErrorMessage("admin only")).toBe(SERIES_ERRORS.admin);
    expect(seriesErrorMessage("a post is listed twice")).toBe(SERIES_ERRORS.invalid);
    expect(seriesErrorMessage("invalid series or list")).toBe(SERIES_ERRORS.invalid);
    expect(seriesErrorMessage("something else")).toBe(SERIES_ERRORS.generic);
    expect(seriesErrorMessage(undefined)).toBe(SERIES_ERRORS.generic);
  });
});

describe("parseSeriesName", () => {
  it("gives the title (spaces tidied) and the slug a series is known by", () => {
    expect(parseSeriesName("  Learn   Kubernetes  ")).toEqual({ title: "Learn Kubernetes", slug: "learn-kubernetes" });
    expect(parseSeriesName("Lập trình Đẹp")).toEqual({ title: "Lập trình Đẹp", slug: "lap-trinh-dep" });
  });
  it("makes one series of names that differ only in case, spacing or accents", () => {
    expect(parseSeriesName("Learn K8s")?.slug).toBe(parseSeriesName("learn  k8s")?.slug);
  });
  it("turns away names with nothing to go by, or too long", () => {
    for (const bad of ["", "   ", "***", "!!", 5, null, undefined, "a".repeat(101)]) expect(parseSeriesName(bad)).toBeNull();
    expect(parseSeriesName("a".repeat(100))).not.toBeNull();
  });
});

describe("appendPositions", () => {
  it("numbers the new posts after the last one", () => {
    expect(appendPositions(4, 3)).toEqual([5, 6, 7]);
    expect(appendPositions(null, 2)).toEqual([1, 2]);
    expect(appendPositions(0, 1)).toEqual([1]);
    expect(appendPositions(7, 0)).toEqual([]);
  });
  it("refuses what would pass the last position", () => {
    expect(appendPositions(9998, 2)).toBeNull();
    expect(appendPositions(9997, 2)).toEqual([9998, 9999]);
    expect(appendPositions(9999, 1)).toBeNull();
  });
});
