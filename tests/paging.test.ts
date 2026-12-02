import { describe, expect, it } from "vitest";
import { clampPage, offsetOf, pageCount, parsePage } from "@/lib/paging";

describe("parsePage", () => {
  it("reads a whole number from 1", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(["2", "9"])).toBe(2);
  });
  it("treats anything else as page 1", () => {
    for (const v of [undefined, "", "0", "-2", "1.5", "abc", "1e3x", "999999999"]) expect(parsePage(v)).toBe(1);
  });
});

describe("page maths", () => {
  it("counts pages, at least one", () => {
    expect(pageCount(0, 12)).toBe(1);
    expect(pageCount(12, 12)).toBe(1);
    expect(pageCount(13, 12)).toBe(2);
    expect(pageCount(100, 12)).toBe(9);
  });
  it("clamps a page past the end", () => {
    expect(clampPage(40, 9)).toBe(9);
    expect(clampPage(0, 9)).toBe(1);
    expect(clampPage(5, 9)).toBe(5);
  });
  it("gives the row offset", () => {
    expect(offsetOf(1, 12)).toBe(0);
    expect(offsetOf(3, 12)).toBe(24);
  });
});
