import { describe, expect, it } from "vitest";
import { weightedCache } from "@/lib/weighted-cache";

describe("weightedCache", () => {
  it("gives back what was put in", () => {
    const c = weightedCache<number>(10);
    c.set("a", 1, 4);
    expect(c.get("a")).toBe(1);
    expect(c.get("b")).toBeUndefined();
  });

  it("drops the least recently used when the weights pass the limit", () => {
    const c = weightedCache<number>(10);
    c.set("a", 1, 4);
    c.set("b", 2, 4);
    c.get("a"); // now b is the older one
    c.set("c", 3, 4);
    expect([c.get("a"), c.get("b"), c.get("c")]).toEqual([1, undefined, 3]);
  });

  it("does not keep an entry heavier than the whole cache, nor drop others for it", () => {
    const c = weightedCache<number>(10);
    c.set("a", 1, 4);
    c.set("huge", 2, 11);
    expect(c.get("huge")).toBeUndefined();
    expect(c.get("a")).toBe(1);
  });

  it("counts an entry once when it is set again or deleted", () => {
    const c = weightedCache<number>(10);
    c.set("a", 1, 6);
    c.set("a", 2, 6);
    c.set("b", 3, 4);
    expect([c.get("a"), c.get("b")]).toEqual([2, 3]);
    c.delete("a");
    c.set("d", 4, 6);
    expect([c.get("b"), c.get("d")]).toEqual([3, 4]);
  });
});
