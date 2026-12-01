import { describe, expect, it } from "vitest";
import { hasFrontmatter, parseMarkdownFile } from "@/lib/frontmatter";

describe("parseMarkdownFile", () => {
  it("reads front matter fields", () => {
    const doc = parseMarkdownFile(
      `---\ntitle: "Docker cơ bản"\ntags: [Docker, DevOps]\ndescription: Giới thiệu nhanh\ndraft: true\nslug: Docker Co Ban\n---\n\n## Nội dung\n\nxin chào`,
    );
    expect(doc.title).toBe("Docker cơ bản");
    expect(doc.tags).toEqual(["docker", "devops"]);
    expect(doc.excerpt).toBe("Giới thiệu nhanh");
    expect(doc.status).toBe("private");
    expect(doc.slug).toBe("docker-co-ban");
    expect(doc.body.startsWith("## Nội dung")).toBe(true);
  });
  it("reads a YAML list of tags and CRLF line endings", () => {
    const doc = parseMarkdownFile("---\r\ntitle: A\r\ntags:\r\n  - one\r\n  - two\r\n---\r\ntext");
    expect(doc.tags).toEqual(["one", "two"]);
    expect(doc.body).toBe("text");
  });
  it("uses the first # heading as the title when there is no front matter", () => {
    const doc = parseMarkdownFile("# Tiêu đề bài\n\nNội dung");
    expect(doc.title).toBe("Tiêu đề bài");
    expect(doc.body).toBe("Nội dung");
    expect(doc.tags).toBeUndefined();
  });
  it("leaves plain Markdown alone", () => {
    const doc = parseMarkdownFile("chỉ có chữ\n\n## mục");
    expect(doc.title).toBeUndefined();
    expect(doc.body).toBe("chỉ có chữ\n\n## mục");
  });
  it("detects front matter", () => {
    expect(hasFrontmatter("---\ntitle: x\n---\nbody")).toBe(true);
    expect(hasFrontmatter("--- not front matter")).toBe(false);
  });
});

import { toMarkdownFile } from "@/lib/frontmatter";

describe("toMarkdownFile", () => {
  const note = {
    title: 'Docker: "cơ bản" & hơn thế',
    slug: "docker-co-ban",
    tags: ["docker", "c#"],
    excerpt: "Một dòng: tóm tắt",
    status: "unlisted" as const,
    published_at: "2026-12-01T10:00:00+00:00",
    content_md: "\n## Mục\n\nnội dung\n\n",
  };
  it("round-trips through parseMarkdownFile", () => {
    const doc = parseMarkdownFile(toMarkdownFile(note));
    expect(doc.title).toBe(note.title);
    expect(doc.slug).toBe(note.slug);
    expect(doc.tags).toEqual(note.tags);
    expect(doc.excerpt).toBe(note.excerpt);
    expect(doc.status).toBe("unlisted");
    expect(doc.body).toBe("## Mục\n\nnội dung\n");
  });
});
