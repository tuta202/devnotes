import { describe, expect, it } from "vitest";
import { extractWikilinks, findNote, linksTo, resolveWikilinks } from "@/lib/wikilinks";
import { findLocalImages } from "@/lib/markdown-images";

const index = [
  { id: "id-docker", slug: "docker-compose-co-ban", title: "Docker Compose cơ bản" },
  { id: "id-git", slug: "git-nang-cao", title: "Git nâng cao" },
];

describe("wikilinks", () => {
  it("matches by title, slug and ignores accents and case", () => {
    expect(findNote("Docker Compose cơ bản", index)?.slug).toBe("docker-compose-co-ban");
    expect(findNote("docker-compose-co-ban", index)?.slug).toBe("docker-compose-co-ban");
    expect(findNote("GIT NANG CAO", index)?.slug).toBe("git-nang-cao");
    expect(findNote("không có", index)).toBeUndefined();
  });
  it("resolves to links, with an optional label", () => {
    const out = resolveWikilinks("Xem [[Git nâng cao]] và [[git-nang-cao|bài này]].", index);
    expect(out).toBe("Xem [Git nâng cao](/admin/id-git/read) và [bài này](/admin/id-git/read).");
    // a note without an id has nowhere to open: plain text
    expect(resolveWikilinks("Xem [[Git nâng cao]].", [{ slug: "git-nang-cao", title: "Git nâng cao" }])).toBe("Xem Git nâng cao.");
  });
  it("shows plain text for a missing note, or keeps it for the preview", () => {
    expect(resolveWikilinks("a [[Chưa có]] b", index)).toBe("a Chưa có b");
    expect(resolveWikilinks("a [[Chưa có]] b", index, { keepUnresolved: true })).toBe("a [[Chưa có]] b");
  });
  it("leaves code alone", () => {
    const md = "`[[Git nâng cao]]`\n\n```md\n[[Git nâng cao]]\n```\n";
    expect(resolveWikilinks(md, index)).toBe(md);
    expect(extractWikilinks(md)).toEqual([]);
  });
  it("finds backlinks", () => {
    expect(linksTo("đọc [[Docker Compose cơ bản]] trước", index[0])).toBe(true);
    expect(linksTo("đọc [[Docker Compose cơ bản]] trước", index[1])).toBe(false);
  });
  it("does not treat inline code images as local images", () => {
    expect(findLocalImages("`![a](./x.png)` ![b](./y.png)")).toEqual(["./y.png"]);
  });
});
