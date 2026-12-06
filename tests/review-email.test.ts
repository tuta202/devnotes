import { describe, expect, it, vi } from "vitest";
import { buildDigest, groupByPerson, recipientFor, reviewEmailForPeople, selectRecipients } from "@/lib/review-email";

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


describe("review e-mail per person", () => {
  const rows = [
    { user_id: "u1", email: "a@example.com", is_owner: true, note_id: "n1", title: "Owner note", due_on: "2026-12-05" },
    { user_id: "u1", email: "a@example.com", is_owner: true, note_id: "n2", title: "Owner note 2", due_on: "2026-12-06" },
    { user_id: "u2", email: "b@example.com", is_owner: false, note_id: "n3", title: "Private title of B", due_on: "2026-12-06" },
  ];

  it("groups the rows by person and keeps each person's notes apart", () => {
    const people = groupByPerson(rows);
    expect(people.map((p) => p.userId)).toEqual(["u1", "u2"]);
    expect(people[0].due.map((n) => n.title)).toEqual(["Owner note", "Owner note 2"]);
    expect(people[1].due.map((n) => n.title)).toEqual(["Private title of B"]);
    expect(JSON.stringify(people[0])).not.toContain("Private title of B");
  });

  it("builds an e-mail that holds only that person's notes", () => {
    const [owner, other] = groupByPerson(rows);
    expect(buildDigest(owner.due, "https://x.test", "2026-12-06")?.text).not.toContain("Private title of B");
    expect(buildDigest(other.due, "https://x.test", "2026-12-06")?.text).not.toContain("Owner note");
    expect(groupByPerson([])).toEqual([]);
  });

  it("sends to the account's address, except the owner's override", () => {
    const [owner, other] = groupByPerson(rows);
    expect(recipientFor(other, "override@example.com")).toBe("b@example.com");
    expect(recipientFor(owner, "override@example.com")).toBe("override@example.com");
    expect(recipientFor(owner)).toBe("a@example.com");
  });

  it("sends only to the owner unless the other people are switched on", () => {
    const people = groupByPerson(rows);
    expect(selectRecipients(people, false).map((p) => p.userId)).toEqual(["u1"]);
    expect(selectRecipients(people, true).map((p) => p.userId)).toEqual(["u1", "u2"]);
  });

  it("reads the switch from REVIEW_EMAIL_PEOPLE (off unless exactly 1)", () => {
    const old = process.env.REVIEW_EMAIL_PEOPLE;
    try {
      delete process.env.REVIEW_EMAIL_PEOPLE;
      expect(reviewEmailForPeople()).toBe(false);
      process.env.REVIEW_EMAIL_PEOPLE = "true";
      expect(reviewEmailForPeople()).toBe(false);
      process.env.REVIEW_EMAIL_PEOPLE = "1";
      expect(reviewEmailForPeople()).toBe(true);
    } finally {
      if (old === undefined) delete process.env.REVIEW_EMAIL_PEOPLE;
      else process.env.REVIEW_EMAIL_PEOPLE = old;
    }
  });
});
