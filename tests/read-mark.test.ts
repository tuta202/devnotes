import { describe, expect, it } from "vitest";
import { READ_SHARE, reachedEnd } from "@/lib/read-mark";

describe("reachedEnd", () => {
  it("is false at the top of a long article", () => {
    expect(reachedEnd(0, 5000, 800)).toBe(false);
  });

  it("is false while less than 90% of the article has come into view", () => {
    // the article starts 100 px above the window's top edge; the window shows down to 100 + 800 = 900 px of 5000
    expect(reachedEnd(-100, 5000, 800)).toBe(false);
    expect(reachedEnd(-3699, 5000, 800)).toBe(false); // 4499 of 5000
  });

  it("is true once 90% has come into view", () => {
    expect(reachedEnd(-3700, 5000, 800)).toBe(true); // exactly 4500 of 5000
    expect(reachedEnd(-4200, 5000, 800)).toBe(true);
  });

  it("is true at once for an article that fits on the screen (the time rule decides, not this)", () => {
    expect(reachedEnd(120, 400, 900)).toBe(true);
  });

  it("is false when the article has no height yet", () => {
    expect(reachedEnd(0, 0, 800)).toBe(false);
    expect(reachedEnd(0, Number.NaN, 800)).toBe(false);
  });

  it("takes the share as an argument", () => {
    expect(READ_SHARE).toBe(0.9);
    expect(reachedEnd(-100, 5000, 800, 0.2)).toBe(false);
    expect(reachedEnd(-100, 1000, 800, 0.5)).toBe(true);
  });
});
