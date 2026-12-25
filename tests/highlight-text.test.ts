import { describe, expect, it } from "vitest";
import { anchorAt, findHighlight, newestKept, parseAnchor, sameWords, withNote } from "../src/lib/highlight-text";

const TEXT = "Route 53 answers DNS queries. A weighted policy splits traffic between two records.";
const at = (words: string) => ({ start: TEXT.indexOf(words), end: TEXT.indexOf(words) + words.length });

describe("highlight-text", () => {
  const words = "weighted policy splits traffic";
  const anchor = anchorAt(TEXT, at(words).start, at(words).end, 1000, 1)!;

  it("finds the words again after the text around them changed", () => {
    const found = findHighlight(`New first sentence. ${TEXT}`, anchor)!;
    expect(`New first sentence. ${TEXT}`.slice(found.start, found.end)).toBe(words);
    expect(found.moved).toBe(false);
  });
  it("gives nothing back when the words are gone", () => {
    expect(findHighlight("Something else entirely.", anchor)).toBeNull();
  });
  it("takes no more than the caller allows", () => {
    expect(anchorAt(TEXT, 0, TEXT.length, 10)).toBeNull();
    expect(parseAnchor(anchor, 10)).toBeNull();
    expect(parseAnchor(anchor, 1000)).toEqual(anchor);
  });
  it("keeps the ones with a note when there are too many", () => {
    const list = withNote([anchor, { ...anchor, id: "b" }, { ...anchor, id: "c" }], anchor.id, "mine");
    expect(newestKept(list, 2).map((h) => h.id)).toEqual([anchor.id, "c"]);
    expect(sameWords(list[1], list[2])).toBe(true);
  });
});
