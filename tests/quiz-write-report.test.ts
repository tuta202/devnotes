import { describe, expect, it } from "vitest";
import { describeWrite, leftOutOf } from "../src/components/quiz/quiz-api";

describe("describeWrite", () => {
  it("says what was left out and why, kind by kind, with the extra ones as plain information", () => {
    const notes = describeWrite({
      perKind: {
        essay: { wrote: 5, dropped: 1, unconfirmed: 2, surplus: 1 },
        choice: { wrote: 3, dropped: 0, missed: 1 },
      },
      failed: { blank: "The AI did not answer." },
    });
    expect(notes.map((n) => n.tone)).toEqual(["warning", "warning", "info", "warning", "warning"]);
    expect(notes[0].text).toBe("1 suggested open question was left out because it did not match the post closely enough.");
    expect(notes[1].text).toContain("2 suggested open questions were left out because a check could not confirm their answers");
    expect(notes[3].text).toContain("1 part of the post got no multiple-choice questions");
    expect(notes[4].text).toBe("The fill-in-the-blank questions were not written: The AI did not answer.");
  });

  it("says nothing when everything was saved", () => {
    expect(describeWrite({ perKind: { essay: { wrote: 4, dropped: 0 } } })).toEqual([]);
  });
});

describe("leftOutOf", () => {
  it("lists the left-out questions in the order of the kinds, each with its kind", () => {
    const item = { question: "Q", answer: "A", reason: "unsupported" as const, source: "S" };
    expect(leftOutOf({ perKind: { choice: { wrote: 1, dropped: 0, leftOut: [item] }, essay: { wrote: 1, dropped: 0, leftOut: [item] } } }).map((x) => x.kind)).toEqual(["essay", "choice"]);
  });
});
