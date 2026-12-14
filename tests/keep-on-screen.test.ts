import { describe, expect, it } from "vitest";
import { shiftIntoView } from "../src/lib/keep-on-screen";

describe("shiftIntoView", () => {
  it.each([
    ["leaves a box that fits", 50, 300, 390, 0],
    ["pushes a box in from the left edge", -35, 221, 390, 43],
    ["pulls a box back from the right edge", 151, 343, 320, -31],
    ["keeps the left edge when the box is wider than the screen", 40, 440, 320, -32],
  ])("%s", (_, left, right, width, expected) => {
    expect(shiftIntoView(left, right, width)).toBe(expected);
  });
});
