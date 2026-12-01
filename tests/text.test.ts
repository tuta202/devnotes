import { describe, expect, it } from "vitest";
import { makeExcerpt, normalizeTag, parseTags, readingMinutes, slugify, stripMarkdown } from "@/lib/text";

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
