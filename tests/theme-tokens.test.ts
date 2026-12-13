import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

/** The colour variables declared in the block that starts with `selector`. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`no ${selector} block in globals.css`);
  const body = css.slice(start + selector.length, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]));
}

const light = tokens(":root {");
const byDevice = tokens(':root:not([data-theme="light"]) {');
const byChoice = tokens(':root[data-theme="dark"] {');

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour, background it is written on. */
const PAIRS: [string, string][] = [
  ["fg", "canvas"],
  ["fg", "surface"],
  ["fg-muted", "surface"],
  ["fg-muted", "surface-2"],
  ["fg-muted", "canvas"],
  ["fg-subtle", "surface"],
  ["on-brand", "brand"],
  ["on-brand", "brand-hover"],
  ["brand-fg", "brand-subtle"],
  ["sidebar-fg", "sidebar"],
  ["sidebar-muted", "sidebar"],
  ["sidebar-active-fg", "sidebar-active"],
];

describe("theme colours", () => {
  it("has the same dark palette for the device setting and for the chosen theme", () => {
    expect(byChoice).toEqual(byDevice);
  });

  it.each([
    ["light", light],
    ["dark", { ...light, ...byChoice }],
  ])("keeps text readable in the %s theme (4.5:1 or better)", (_name, t) => {
    const low = PAIRS.filter(([text, bg]) => !t[text] || !t[bg] || contrast(t[text], t[bg]) < 4.5).map(([text, bg]) => `${text} on ${bg}: ${t[text] && t[bg] ? contrast(t[text], t[bg]).toFixed(2) : "missing"}`);
    expect(low).toEqual([]);
  });
});
