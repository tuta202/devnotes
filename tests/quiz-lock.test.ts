import { describe, expect, it } from "vitest";
import { beginWriting, endWriting, isWriting } from "@/lib/quiz-lock";

describe("quiz writing lock", () => {
  it("lets one run start per note and says so while it runs", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(isWriting(id)).toBe(false);
    expect(beginWriting(id)).toBe(true);
    expect(isWriting(id)).toBe(true);
    expect(beginWriting(id)).toBe(false); // a second click is told to wait
    endWriting(id);
    expect(isWriting(id)).toBe(false);
    expect(beginWriting(id)).toBe(true); // free again once it ended (also after a failure: the route releases in `finally`)
    endWriting(id);
  });

  it("does not mix up two notes", () => {
    const a = "00000000-0000-4000-8000-00000000000a";
    const b = "00000000-0000-4000-8000-00000000000b";
    expect(beginWriting(a)).toBe(true);
    expect(isWriting(b)).toBe(false);
    expect(beginWriting(b)).toBe(true);
    endWriting(a);
    endWriting(b);
  });
});
