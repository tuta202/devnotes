import { describe, expect, it } from "vitest";
import { formatDate, makeExcerpt, normalizeTag, parseTags, readingMinutes, slugify, stripMarkdown } from "@/lib/text";

describe("slugify", () => {
  it("removes Vietnamese accents and đ", () => {
    expect(slugify("Học Kubernetes từ đầu")).toBe("hoc-kubernetes-tu-dau");
    expect(slugify("Đường dẫn đẹp!")).toBe("duong-dan-dep");
  });
  it("collapses symbols and trims dashes", () => {
    expect(slugify("  C++ & Rust: so sánh?? ")).toBe("c-rust-so-sanh");
  });
  it("returns an empty string when nothing usable is left", () => {
    expect(slugify("🚀🚀")).toBe("");
  });
  it("respects the maximum length without a trailing dash", () => {
    const s = slugify("a".repeat(40) + " " + "b".repeat(60), 50);
    expect(s.length).toBeLessThanOrEqual(50);
    expect(s.endsWith("-")).toBe(false);
  });
});

describe("tags", () => {
  it("normalizes one tag", () => {
    expect(normalizeTag("#Docker Compose")).toBe("docker-compose");
    expect(normalizeTag("C#")).toBe("c#");
    expect(normalizeTag("Lập trình")).toBe("lap-trinh");
  });
  it("parses comma and hash separated lists without duplicates", () => {
    expect(parseTags("docker, Linux,, docker  #web")).toEqual(["docker", "linux", "web"]);
  });
  it("keeps at most 10", () => {
    expect(parseTags(Array.from({ length: 15 }, (_, i) => `t${i}`).join(","))).toHaveLength(10);
  });
});

describe("text helpers", () => {
  const md = "# Tiêu đề\n\nĐây là **đoạn** văn có [link](https://x.dev) và `code`.\n\n```ts\nconst a = 1;\n```\n\n- một\n- hai";
  it("strips formatting", () => {
    const t = stripMarkdown(md);
    expect(t).toContain("Đây là đoạn văn có link và code.");
    expect(t).not.toContain("const a");
    expect(t).not.toContain("**");
  });
  it("cuts the excerpt at a word boundary", () => {
    const ex = makeExcerpt("từ ".repeat(200), 50);
    expect(ex.length).toBeLessThanOrEqual(51);
    expect(ex.endsWith("…")).toBe(true);
  });
  it("leaves headings and a leading date/author line out of the excerpt", () => {
    const md = "Dec 1, 2026 · @Tran Anh Tu\n\n## 1. Tổng quan\n\nTrên AWS, traffic được chia bởi ELB.\n\n### Chi tiết\n\nCòn GCP thì khác.";
    expect(makeExcerpt(md)).toBe("Trên AWS, traffic được chia bởi ELB. Còn GCP thì khác.");
    expect(makeExcerpt("2026-12-01 | Tran Anh Tu\n\nNội dung.")).toBe("Nội dung.");
  });
  it("keeps a first paragraph that merely starts with a date but is a sentence", () => {
    const long = "Dec 1, 2026 was the day we moved the whole production system over to the new cluster after months of preparation and testing.";
    expect(makeExcerpt(long)).toBe(long);
  });
  it("falls back to the headings when the note has nothing else", () => {
    expect(makeExcerpt("# Only a title")).toBe("Only a title");
  });
  it("estimates reading time, at least one minute", () => {
    expect(readingMinutes("ngắn")).toBe(1);
    expect(readingMinutes("từ ".repeat(450))).toBe(3);
  });
});

describe("tags with a # inside", () => {
  it("keeps c# and splits #a #b", () => {
    expect(parseTags("c#, #web #api")).toEqual(["c#", "web", "api"]);
  });
});

describe("formatDate", () => {
  // The same shape as in cloud-cert-prep, and the day of Vietnam whatever the server's zone is.
  it("writes day, month, year", () => {
    expect(formatDate("2026-12-13T02:00:00Z")).toBe("13 Dec 2026");
    expect(formatDate("2026-12-13T18:00:00Z")).toBe("14 Dec 2026");
  });
});
