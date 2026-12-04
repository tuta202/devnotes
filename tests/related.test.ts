import { describe, expect, it } from "vitest";
import { internalNoteSlugs, rankRelated } from "@/lib/related";

const n = (slug: string, tags: string[], published_at: string | null = "2026-01-01") => ({ slug, tags, published_at });

describe("rankRelated", () => {
  const current = { slug: "me", tags: ["aws", "ecs", "Docker"] };
  it("puts the notes with most shared tags first, then the newest", () => {
    const list = [n("one", ["aws"], "2026-03-01"), n("three", ["aws", "ecs", "docker"]), n("two-old", ["aws", "ecs"], "2026-01-01"), n("two-new", ["ecs", "aws"], "2026-02-01")];
    expect(rankRelated(current, list, { limit: 10 }).map((x) => x.slug)).toEqual(["three", "two-new", "two-old", "one"]);
  });
  it("ignores case, the note itself, excluded notes and notes with nothing in common", () => {
    const list = [n("me", ["aws"]), n("skip", ["aws"]), n("none", ["python"]), n("ok", ["DOCKER"]), n("untagged", [])];
    expect(rankRelated(current, list, { exclude: ["skip"] }).map((x) => x.slug)).toEqual(["ok"]);
  });
  it("returns at most `limit`, and nothing for a note without tags", () => {
    const list = [n("a", ["aws"]), n("b", ["aws"]), n("c", ["aws"]), n("d", ["aws"])];
    expect(rankRelated(current, list)).toHaveLength(3);
    expect(rankRelated({ slug: "x", tags: [] }, list)).toEqual([]);
  });
  it("handles a missing publication date", () => {
    expect(rankRelated(current, [n("a", ["aws"], null), n("b", ["aws"], "2026-01-01")]).map((x) => x.slug)).toEqual(["b", "a"]);
  });
});

describe("internalNoteSlugs", () => {
  it("finds the notes an article links to, once each", () => {
    const md = "See [A](/p/note-a) and [B](/p/note-b#part), again [A](/p/note-a), [site](https://x.dev/p/other) and ![img](/images/p/x.png).";
    expect(internalNoteSlugs(md)).toEqual(["note-a", "note-b"]);
  });
  it("stops at the limit", () => {
    const md = Array.from({ length: 10 }, (_, i) => `[x](/p/n${i})`).join(" ");
    expect(internalNoteSlugs(md, 4)).toHaveLength(4);
  });
});
