import { describe, expect, it } from "vitest";
import { fixHeadingLevels } from "@/lib/heading-levels";
import { extractOutline, outlineStats } from "@/lib/outline";

const levels = (md: string) => extractOutline(md).map((h) => h.level);
/** The note with every heading's run of "#" removed: it must be the same before and after a fix. */
const withoutHashes = (md: string) => md.replace(/^( {0,3})#{1,6}(?=[ \t]+\S)/gm, "$1");

describe("fixHeadingLevels", () => {
  it("nests by order: a deeper heading is a child, a heading back at an earlier level is a sibling of it", () => {
    const md = "# Docker notes\n\nintro\n\n#### Images\n\ntext\n\n## Containers\n\ntext\n\n# Volumes\n\ntext\n\n###### Bind mounts\n\ntext";
    const r = fixHeadingLevels(md);
    expect(levels(r.text)).toEqual([2, 3, 3, 2, 3]);
    expect(r.text).toBe("## Docker notes\n\nintro\n\n### Images\n\ntext\n\n### Containers\n\ntext\n\n## Volumes\n\ntext\n\n### Bind mounts\n\ntext");
    expect(r.changed).toBe(5);
    expect(r.headings).toBe(5);
  });

  it("leaves a note whose levels are already consistent exactly as it is", () => {
    const md = "## A\n\n### B\n\n### C\n\n#### D\n\n## E\n\ntext";
    const r = fixHeadingLevels(md);
    expect(r.text).toBe(md);
    expect(r.changed).toBe(0);
    expect(r.headings).toBe(5);
  });

  it("closes the gaps: no level is skipped", () => {
    expect(levels(fixHeadingLevels("## A\n\n#### B\n\n###### C\n\n## D").text)).toEqual([2, 3, 4, 2]);
  });

  it("starts at ## even when the note starts deeper or only uses #", () => {
    expect(levels(fixHeadingLevels("### A\n\n### B\n\n#### C").text)).toEqual([2, 2, 3]);
    expect(levels(fixHeadingLevels("# A\n\n# B\n\n## C").text)).toEqual([2, 2, 3]);
  });

  it("takes a single # at the top as the note's title: it becomes ## and its sections stay ##", () => {
    const r = fixHeadingLevels("# My note\n\n## One\n\n### One.a\n\n## Two");
    expect(levels(r.text)).toEqual([2, 2, 3, 2]);
    expect(r.changed).toBe(1);
  });

  it("does not take a # for a title when it is not the only one, or not the first heading", () => {
    expect(levels(fixHeadingLevels("# A\n\n## B\n\n# C").text)).toEqual([2, 3, 2]);
    expect(levels(fixHeadingLevels("## A\n\n# B\n\n## C").text)).toEqual([2, 2, 3]);
  });

  it("does not collapse a valid structure that merely starts at ## (a ## with ### under it)", () => {
    const md = "## Intro\n\n### a\n\n### b";
    expect(fixHeadingLevels(md)).toEqual({ text: md, changed: 0, headings: 3 });
  });

  it("goes no deeper than ######", () => {
    const md = Array.from({ length: 8 }, (_, i) => `${"#".repeat(i + 1 > 6 ? 6 : i + 1)} H${i}`).join("\n\n");
    expect(Math.max(...levels(fixHeadingLevels(md).text))).toBeLessThanOrEqual(6);
    const deep = "# a\n\n## b\n\n### c\n\n#### d\n\n##### e\n\n###### f\n\n###### g";
    expect(Math.max(...levels(fixHeadingLevels(deep).text))).toBe(6);
  });

  it("never touches a heading-looking line inside a code block, whatever the fence", () => {
    const md = "# A\n\n```bash\n# comment\n#### not a heading\n```\n\n~~~\n# in tildes\n~~~\n\n````md\n```\n# deeper fence\n```\n````\n\n#### B";
    const r = fixHeadingLevels(md);
    expect(r.text).toContain("```bash\n# comment\n#### not a heading\n```");
    expect(r.text).toContain("~~~\n# in tildes\n~~~");
    expect(r.text).toContain("```\n# deeper fence\n```");
    expect(levels(r.text)).toEqual([2, 2]); // the single # is a title, so the "####" after it is a first-level section
    expect(r.headings).toBe(2);
  });

  it("does not take #hashtags, seven hashes or an empty heading for headings", () => {
    const md = "#hashtag\n\n####### seven\n\n##\n\n## \n\n## Real";
    const r = fixHeadingLevels(md);
    expect(r.text).toBe("#hashtag\n\n####### seven\n\n##\n\n## \n\n## Real");
    expect(r.headings).toBe(1);
    expect(r.changed).toBe(0);
  });

  it("changes nothing but the run of # of a heading: text, spaces, closing hashes, indentation and line endings stay", () => {
    const md = "### Title  ##\r\n\r\n   ##### Indented *and* `code`   \r\n\r\ntext with # and ## inside\r\n\r\n## Back #\r\n";
    const r = fixHeadingLevels(md);
    expect(withoutHashes(r.text)).toBe(withoutHashes(md));
    expect(r.text).toBe("## Title  ##\r\n\r\n   ### Indented *and* `code`   \r\n\r\ntext with # and ## inside\r\n\r\n## Back #\r\n");
  });

  it("is idempotent: fixing a fixed note changes nothing", () => {
    const md = "#### a\n\n# b\n\n###### c\n\n## d\n\n# e\n\n### f";
    const once = fixHeadingLevels(md);
    const twice = fixHeadingLevels(once.text);
    expect(twice.text).toBe(once.text);
    expect(twice.changed).toBe(0);
  });

  it("leaves no # heading, no skipped level and no change of the rest, for many shapes of messy note", () => {
    const rnd = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let seed = 1; seed <= 40; seed++) {
      const r = rnd(seed);
      const md = Array.from({ length: 3 + Math.floor(r() * 12) }, (_, i) => `${"#".repeat(1 + Math.floor(r() * 6))} Heading ${i}\n\nParagraph ${i}.`).join("\n\n");
      const fixed = fixHeadingLevels(md);
      const stats = outlineStats(extractOutline(fixed.text));
      expect(stats.h1, md).toBe(0);
      expect(stats.skips, md).toBe(0);
      expect(withoutHashes(fixed.text)).toBe(withoutHashes(md));
      expect(fixHeadingLevels(fixed.text).changed).toBe(0);
    }
  });

  it("handles notes without headings and empty notes", () => {
    expect(fixHeadingLevels("just text\n\n- a list")).toEqual({ text: "just text\n\n- a list", changed: 0, headings: 0 });
    expect(fixHeadingLevels("")).toEqual({ text: "", changed: 0, headings: 0 });
  });
});
