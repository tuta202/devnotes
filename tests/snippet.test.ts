import { describe, expect, it } from "vitest";
import { parseSnippet } from "@/lib/snippet";

const S = "\u0001";
const E = "\u0002";

describe("parseSnippet", () => {
  it("splits a passage into plain and matching parts", () => {
    expect(parseSnippet(`Pods talk through a ${S}Service${E}. The proxy routes.`)).toEqual([
      { text: "Pods talk through a ", hit: false },
      { text: "Service", hit: true },
      { text: ". The proxy routes.", hit: false },
    ]);
  });
  it("starts with a match and ends with one", () => {
    expect(parseSnippet(`${S}Docker${E} and ${S}Compose${E}`)).toEqual([
      { text: "Docker", hit: true },
      { text: " and ", hit: false },
      { text: "Compose", hit: true },
    ]);
  });
  it("has nothing to show without a match, or without a passage", () => {
    for (const raw of [null, undefined, "", "just text, no marks"]) expect(parseSnippet(raw)).toEqual([]);
  });
  it("drops Markdown marks and reads links as their text, on one line", () => {
    const parts = parseSnippet(`## Title\n\n> see [the ${S}guide${E}](https://example.com/x) and \`code\`\n\n**bold**`);
    expect(parts.map((p) => p.text).join("")).toBe(" Title see the guide and code bold".trim());
    expect(parts.find((p) => p.hit)?.text).toBe("guide");
  });
  it("never produces markup: angle brackets stay text", () => {
    const parts = parseSnippet(`<img src=x onerror=alert(1)> ${S}x${E}`);
    expect(parts[0].text).toContain("<img");
    expect(parts.every((p) => typeof p.text === "string")).toBe(true);
  });
});
