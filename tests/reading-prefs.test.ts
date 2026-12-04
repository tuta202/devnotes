import { describe, expect, it } from "vitest";
import { DEFAULT_READ_PREFS, isDefaultReadPrefs, parseReadPrefs, readPrefsInitScript } from "@/lib/reading-prefs";

describe("parseReadPrefs", () => {
  it("reads what was stored", () => {
    expect(parseReadPrefs('{"font":"serif","width":"narrow","leading":"relaxed"}')).toEqual({ font: "serif", width: "narrow", leading: "relaxed" });
  });
  it("falls back per part, never throwing on a hand-edited or broken value", () => {
    expect(parseReadPrefs('{"font":"comic","width":"narrow"}')).toEqual({ ...DEFAULT_READ_PREFS, width: "narrow" });
    for (const raw of [null, undefined, "", "{", "null", "[]", "42", '"serif"']) expect(parseReadPrefs(raw)).toEqual(DEFAULT_READ_PREFS);
  });
  it("knows the default", () => {
    expect(isDefaultReadPrefs(DEFAULT_READ_PREFS)).toBe(true);
    expect(isDefaultReadPrefs({ ...DEFAULT_READ_PREFS, font: "serif" })).toBe(false);
  });
  it("has an init script that only names values the CSS knows", () => {
    expect(readPrefsInitScript).toContain("serif");
    expect(readPrefsInitScript).toContain("narrow");
    expect(readPrefsInitScript).toContain("relaxed");
  });
});
