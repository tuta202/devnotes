import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReadMark, ReadProgress, titleTone } from "@/components/read-mark";
import { parseReadParam, passesReadFilter, readProgress } from "@/lib/read-filter";

describe("parseReadParam", () => {
  it("accepts only the two exact values", () => {
    expect(parseReadParam("read")).toBe("read");
    expect(parseReadParam("unread")).toBe("unread");
    expect(parseReadParam(["unread", "read"])).toBe("unread");
    for (const v of [undefined, "", "READ", "all", "1"]) expect(parseReadParam(v)).toBeUndefined();
  });
});

describe("passesReadFilter", () => {
  it("keeps the right posts", () => {
    expect(passesReadFilter(true, undefined)).toBe(true);
    expect(passesReadFilter(false, undefined)).toBe(true);
    expect(passesReadFilter(true, "read")).toBe(true);
    expect(passesReadFilter(false, "read")).toBe(false);
    expect(passesReadFilter(true, "unread")).toBe(false);
    expect(passesReadFilter(false, "unread")).toBe(true);
  });
});

describe("readProgress", () => {
  it("rounds and words the figures", () => {
    expect(readProgress(0, 0)).toEqual({ percent: 0, label: "0 of 0 read" });
    expect(readProgress(1, 3)).toEqual({ percent: 33, label: "1 of 3 read" });
    expect(readProgress(3, 3)).toEqual({ percent: 100, label: "All 3 read" });
    expect(readProgress(1, 1).label).toBe("Read");
  });
  it("clamps nonsense", () => {
    expect(readProgress(9, 4)).toEqual({ percent: 100, label: "All 4 read" });
    expect(readProgress(-2, 4).percent).toBe(0);
  });
});

describe("read marks", () => {
  it("differ in shape and in words", () => {
    const read = renderToStaticMarkup(createElement(ReadMark, { read: true }));
    const unread = renderToStaticMarkup(createElement(ReadMark, { read: false }));
    expect(read).toContain("Read");
    expect(read).toContain("<svg");
    expect(unread).toContain("Not read yet");
    expect(unread).not.toContain("<svg");
  });
  it("dims a read title and strengthens an unread one", () => {
    expect(titleTone(true)).toContain("text-fg-muted");
    expect(titleTone(false)).toContain("font-semibold");
    expect(titleTone(undefined)).toBe(titleTone(false));
  });
  it("reports progress to assistive technology", () => {
    const html = renderToStaticMarkup(createElement(ReadProgress, { read: 1, total: 4 }));
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toContain("1 of 4 read");
  });
});
