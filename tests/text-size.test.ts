import { describe, expect, it } from "vitest";
import { TEXT_SCALES, parseTextScale, stepTextScale, textScaleInitScript } from "@/lib/text-size";

describe("text size", () => {
  it("accepts only the known steps, otherwise the default", () => {
    expect(parseTextScale("1.25")).toBe(1.25);
    expect(parseTextScale("0.9")).toBe(0.9);
    for (const bad of [null, undefined, "", "abc", "3", "0", "-1", "1.2", "NaN"]) expect(parseTextScale(bad)).toBe(1);
  });
  it("steps up and down and stops at both ends", () => {
    expect(stepTextScale(1, 1)).toBe(1.1);
    expect(stepTextScale(1, -1)).toBe(0.9);
    expect(stepTextScale(TEXT_SCALES[0], -1)).toBe(TEXT_SCALES[0]);
    expect(stepTextScale(TEXT_SCALES[TEXT_SCALES.length - 1], 1)).toBe(TEXT_SCALES[TEXT_SCALES.length - 1]);
  });
  it("starts from the default when the current value is not a step", () => {
    expect(stepTextScale(1.2, 1)).toBe(1.1);
  });
  it("has a head script that is plain JavaScript and lists the same steps", () => {
    expect(() => new Function(textScaleInitScript)).not.toThrow();
    expect(textScaleInitScript).toContain(TEXT_SCALES.join(","));
  });
});
