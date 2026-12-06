import { describe, expect, it } from "vitest";
import { DRAFT_MAX_AGE_MS, draftKey, fieldsKey, isWorthKeeping, parseDraft, readDraft, removeDraft, serializeDraft, writeDraft, type DraftFields } from "@/lib/note-draft";

const NOW = 1_800_000_000_000;
const base: DraftFields = { title: "Hello", slug: "hello", tags: "a, b", excerpt: "", content: "text", series: "", order: "" };

/** A stand-in for localStorage. */
function fakeStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("draft keys", () => {
  it("has one key per note and one for the new post", () => {
    expect(draftKey("abc")).toBe("devnotes:draft:abc");
    expect(draftKey()).toBe("devnotes:draft:new");
    expect(draftKey("abc")).not.toBe(draftKey());
  });
});

describe("comparing fields", () => {
  it("ignores how tags are typed and spaces around series and order", () => {
    expect(fieldsKey({ ...base, tags: "b,  a" })).not.toBe(fieldsKey(base)); // order of tags is part of the note
    expect(fieldsKey({ ...base, tags: "a,b" })).toBe(fieldsKey(base));
    expect(fieldsKey({ ...base, series: " Intro ", order: " 2 " })).toBe(fieldsKey({ ...base, series: "Intro", order: "2" }));
  });
  it("does not know about sharing: a draft written by an older version (with a status) is still read, and the status is not compared", () => {
    const old = JSON.stringify({ v: 1, savedAt: NOW, fields: { ...base, status: "unlisted" } });
    expect(parseDraft(old, NOW)?.fields.title).toBe("Hello");
    expect(fieldsKey({ ...base, ...({ status: "unlisted" } as object) } as DraftFields)).toBe(fieldsKey(base));
  });
  it("keeps a draft only when it differs from the note", () => {
    expect(isWorthKeeping(base, base)).toBe(false);
    expect(isWorthKeeping({ ...base, content: "more text" }, base)).toBe(true);
  });
});

describe("parseDraft", () => {
  const good = serializeDraft(base, NOW);

  it("reads back what serializeDraft wrote", () => {
    expect(parseDraft(good, NOW)).toEqual({ v: 1, savedAt: NOW, fields: base });
  });
  it("answers null for nothing, broken JSON, other versions and other shapes", () => {
    for (const raw of [null, undefined, "", "{", "null", "[]", "42", JSON.stringify({ v: 2, savedAt: NOW, fields: base }), JSON.stringify({ v: 1, fields: base }), JSON.stringify({ v: 1, savedAt: NOW })]) {
      expect(parseDraft(raw, NOW)).toBeNull();
    }
  });
  it("rejects a field of the wrong type or a missing one", () => {
    expect(parseDraft(JSON.stringify({ v: 1, savedAt: NOW, fields: { ...base, title: 5 } }), NOW)).toBeNull();
    const withoutContent: Partial<DraftFields> = { ...base };
    delete withoutContent.content;
    expect(parseDraft(JSON.stringify({ v: 1, savedAt: NOW, fields: withoutContent }), NOW)).toBeNull();
  });
  it("drops a draft that is too old, and one with more text than a note may hold", () => {
    expect(parseDraft(good, NOW + DRAFT_MAX_AGE_MS)).not.toBeNull();
    expect(parseDraft(good, NOW + DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(parseDraft(serializeDraft({ ...base, content: "x".repeat(200_001) }, NOW), NOW)).toBeNull();
    expect(parseDraft(serializeDraft({ ...base, content: "x".repeat(200_000) }, NOW), NOW)).not.toBeNull();
  });
});

describe("storage helpers", () => {
  it("writes, reads and removes a draft", () => {
    const store = fakeStore();
    expect(writeDraft("k", base, NOW, store)).toBe(true);
    expect(readDraft("k", NOW, store)?.fields).toEqual(base);
    removeDraft("k", store);
    expect(readDraft("k", NOW, store)).toBeNull();
  });
  it("treats missing or failing storage as no draft, never as an error", () => {
    expect(readDraft("k", NOW, null)).toBeNull();
    expect(writeDraft("k", base, NOW, null)).toBe(false);
    expect(() => removeDraft("k", null)).not.toThrow();
    const broken = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("quota"); },
      removeItem: () => { throw new Error("blocked"); },
    };
    expect(readDraft("k", NOW, broken)).toBeNull();
    expect(writeDraft("k", base, NOW, broken)).toBe(false);
    expect(() => removeDraft("k", broken)).not.toThrow();
  });
});
