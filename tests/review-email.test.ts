import { describe, expect, it, vi } from "vitest";
import { buildDigest } from "@/lib/review-email";

vi.mock("server-only", () => ({}));

describe("buildDigest", () => {
  const today = "2026-12-05";
  it("sends nothing when nothing is due", () => {
    expect(buildDigest([], "https://x.dev", today)).toBeNull();
  });
  it("uses singular and plural subjects", () => {
    expect(buildDigest([{ note_id: "a", title: "A", due_on: today }], "https://x.dev", today)?.subject).toBe("1 note to read again today");
    expect(buildDigest([{ note_id: "a", title: "A", due_on: today }, { note_id: "b", title: "B", due_on: today }], "https://x.dev", today)?.subject).toBe("2 notes to read again today");
  });
  it("links each note and says how late it is", () => {
    const d = buildDigest([{ note_id: "id-1", title: "Docker", due_on: "2026-12-02" }, { note_id: "id-2", title: "Git", due_on: today }], "https://x.dev/", today)!;
    expect(d.html).toContain("https://x.dev/admin/review/id-1");
    expect(d.html).toContain("3 days overdue");
    expect(d.text).toContain("Git (due today)");
    expect(d.text).toContain("https://x.dev/admin/review");
    expect(d.html).not.toContain("x.dev//admin");
  });
  it("escapes titles so a post title cannot inject markup", () => {
    const d = buildDigest([{ note_id: "1", title: `<script>alert("x")</script> & 'q'`, due_on: today }], "https://x.dev", today)!;
    expect(d.html).not.toContain("<script>");
    expect(d.html).toContain("&lt;script&gt;");
    expect(d.html).toContain("&amp;");
  });
});
