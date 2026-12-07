import { describe, expect, it } from "vitest";
import { BOOKMARKED_PARAM, bookmarkValue, parseBookmarkedParam } from "@/lib/bookmarks";

describe("parseBookmarkedParam", () => {
  it("is on only for the exact value 1", () => {
    expect(parseBookmarkedParam("1")).toBe(true);
    expect(parseBookmarkedParam(["1", "0"])).toBe(true);
  });
  it("is off for nothing, for any other value and for an empty list", () => {
    for (const v of [undefined, "", "0", "true", "yes", "01", " 1", "1 ", [], ["0", "1"]]) expect(parseBookmarkedParam(v)).toBe(false);
  });
  it("names the address parameter", () => {
    expect(BOOKMARKED_PARAM).toBe("bookmarked");
  });
});

describe("bookmarkValue", () => {
  it("is the time of the bookmark when on", () => {
    expect(bookmarkValue(true, new Date("2026-12-07T10:00:00.000Z"))).toBe("2026-12-07T10:00:00.000Z");
  });
  it("is null when off", () => {
    expect(bookmarkValue(false)).toBeNull();
  });
});
