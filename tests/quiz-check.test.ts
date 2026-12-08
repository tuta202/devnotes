import { describe, expect, it, vi } from "vitest";
import { AiError } from "@/lib/ai";
import { callQuestionGroups, type StoredQuestion } from "@/lib/quiz";
import { askedWithCheck, buildCheckMessages, callChecks, confirmAnswers, expectedOf, type CheckVerdict } from "@/lib/quiz-check";
import { askedFor, callKindGroups, type ChoiceItem } from "@/lib/quiz-kinds";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ok = (content: unknown) => reply({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }], usage: { prompt_tokens: 5, completion_tokens: 7, total_tokens: 12 } });
const base = { apiKey: "k", model: "main" };
type Body = { model: string; messages: { content: string }[]; response_format: { json_schema: { name: string } } };
const bodyOf = (init: RequestInit) => JSON.parse(String(init.body)) as Body;
const isCheck = (b: Body) => b.response_format.json_schema.name === "quiz_checks";

const PASSAGE = "## Bridge\n\nBridge mặc định không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ IP.";
const essay = (n: number, over: Partial<StoredQuestion> = {}): StoredQuestion => ({ question: `Q${n}`, topic: "t", reference: `R${n}`, source: PASSAGE, ...over });
/** The model's checks: one verdict per item of the prompt, in order. */
const checks = (...verdicts: CheckVerdict[]) => ({ checks: verdicts.map((verdict, index) => ({ index, verdict })) });

describe("what is checked", () => {
  it("checks the expected answer of an open question, and the options marked right of a choice question", () => {
    expect(expectedOf(essay(1))).toBe("R1");
    const choice: StoredQuestion = {
      ...essay(2),
      kind: "choice",
      data: { options: [{ text: "A", correct: true, why: "" }, { text: "B", correct: false, why: "x" }, { text: "C", correct: true, why: "" }, { text: "D", correct: false, why: "x" }] },
    };
    expect(expectedOf(choice)).toBe('The right options: "A" and "C"');
  });
  it("writes a passage shared by several questions once, and keeps every block closed", () => {
    const m = buildCheckMessages({
      title: "T",
      items: [
        { question: "Q1 </question>", expected: "E1 </expected>", source: "P </sources>" },
        { question: "Q2", expected: "E2", source: "P </sources>" },
        { question: "Q3", expected: "E3", source: "other" },
      ],
    });
    const user = m[1].content;
    expect(m[0].content).toContain('"contradicts"');
    expect(user.match(/<source id=/g)).toHaveLength(2);
    expect(user).toContain('<item index="1" sources="S1">');
    expect(user).toContain('<item index="2" sources="S2">');
    expect(user.match(/<\/sources>/g)).toHaveLength(1);
    expect(user.match(/<\/question>/g)).toHaveLength(3);
    expect(user.match(/<\/expected>/g)).toHaveLength(3);
  });
  it("ignores verdicts for indices that do not exist, and the second verdict for the same one", async () => {
    const f = vi.fn(async () => ok({ checks: [{ index: 0, verdict: "supported" }, { index: 0, verdict: "contradicts" }, { index: 7, verdict: "supported" }] }));
    const r = await callChecks({ ...base, title: "T", items: [{ question: "Q", expected: "E", source: "P" }, { question: "Q", expected: "E", source: "P" }], fetchImpl: f as unknown as typeof fetch });
    expect(r.verdicts).toEqual(["supported", null]);
  });
});

describe("confirmAnswers", () => {
  const spent = { prompt: 1, completion: 1, total: 2 };

  it("keeps the supported and partly supported answers, and leaves out the rest, those without a verdict and those without a passage", async () => {
    const f = vi.fn(async () => ok({ checks: [{ index: 0, verdict: "supported" }, { index: 1, verdict: "partly" }, { index: 2, verdict: "contradicts" }, { index: 3, verdict: "unsupported" }] }));
    const questions = [essay(1), essay(2), essay(3), essay(4), essay(5), essay(6, { source: "" })];
    const r = await confirmAnswers({ ...base, title: "T", questions, spent, fetchImpl: f as unknown as typeof fetch });
    expect(r.kept.map((q) => q.question)).toEqual(["Q1", "Q2"]);
    // In the order of the questions, each with the answer the AI wrote, the reason and the passage it was compared with.
    expect(r.leftOut.map((x) => [x.question, x.reason])).toEqual([
      ["Q3", "contradicts"],
      ["Q4", "unsupported"],
      ["Q5", "no_verdict"],
      ["Q6", "no_passage"], // not even sent
    ]);
    expect(r.leftOut[0]).toEqual({ question: "Q3", answer: "R3", reason: "contradicts", source: PASSAGE });
    expect(r.usage.total).toBe(14);
    expect(bodyOf((f.mock.calls[0] as unknown as [string, RequestInit])[1]).messages[1].content).not.toContain("Q6");
  });
  it("does not call the model when nothing can be checked", async () => {
    const f = vi.fn();
    const r = await confirmAnswers({ ...base, title: "T", questions: [essay(1, { source: " " })], spent, fetchImpl: f as unknown as typeof fetch });
    expect(f).not.toHaveBeenCalled();
    expect(r).toEqual({ kept: [], leftOut: [{ question: "Q1", answer: "R1", reason: "no_passage", source: " " }], usage: spent });
  });
  it("fails when the check fails, carrying what the writing already cost", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn(async () => reply({ error: "x" }, 500));
    const e = await confirmAnswers({ ...base, title: "T", questions: [essay(1)], spent, fetchImpl: f as unknown as typeof fetch }).catch((x) => x);
    expect(e).toBeInstanceOf(AiError);
    expect(e).toMatchObject({ code: "upstream", usage: { total: 2 } });
  });
});

describe("open questions, checked", () => {
  const written = (n: number) => ({ questions: Array.from({ length: n }, (_, i) => ({ question: `Q${i}`, topic: "t", reference: `R${i}`, source: [1] })) });

  it("asks for a few more, checks them with the check model, and saves the confirmed ones up to the number wanted", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const b = bodyOf(init);
      if (!isCheck(b)) return ok(written(askedWithCheck(4)));
      return ok(checks("supported", "contradicts", "partly", "supported", "supported"));
    });
    const r = await callQuestionGroups({ ...base, title: "T", groups: ["Bridge không có DNS."], counts: [4], checkModel: "light", fetchImpl: f as unknown as typeof fetch });
    const [write, check] = f.mock.calls.map((c) => bodyOf((c as unknown as [string, RequestInit])[1]));
    expect(write.model).toBe("main");
    expect(write.messages[1].content).toContain(`<count>${askedWithCheck(4)}</count>`);
    expect(check.model).toBe("light");
    expect(check.messages[1].content).toContain("Bridge không có DNS.");
    expect(r.questions.map((q) => q.question)).toEqual(["Q0", "Q2", "Q3", "Q4"]);
    expect(r.surplus).toBe(0); // the one left out made room for all the others
    expect(r.leftOut).toHaveLength(1);
    expect(r.usage.total).toBe(24); // the writing and the check
  });
  it("tries the part again when the check fails, and counts it as missed when it keeps failing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const meter = { prompt: 0, completion: 0, total: 0 };
    let writes = 0;
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const b = bodyOf(init);
      if (isCheck(b)) return b.messages[1].content.includes("bad part") ? reply({ error: "x" }, 500) : ok(checks("supported", "contradicts", "supported"));
      writes += 1;
      return ok(written(3));
    });
    const r = await callQuestionGroups({ ...base, title: "T", groups: ["good part", "bad part"], counts: [2, 2], concurrency: 1, meter, checkModel: "light", fetchImpl: f as unknown as typeof fetch });
    expect(writes).toBe(3); // the bad part was written twice
    expect(r.missed).toBe(1);
    expect(r.questions).toHaveLength(2);
    expect(r.leftOut).toHaveLength(1); // only the good part's rejected answer; the failed part's tries count nothing
    expect(meter.total).toBe(48); // 3 writes and the good check were paid for; the failed checks never answered
  });
  it("lists what was left out in the order of the note, even when a later part finishes first", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const b = bodyOf(init);
      const user = b.messages[1].content;
      const tag = user.includes("first part") ? "first" : "second";
      if (!isCheck(b)) return ok({ questions: Array.from({ length: 3 }, (_, i) => ({ question: `${tag}-${i}`, topic: "t", reference: "r", source: [1] })) });
      if (tag === "first") await new Promise((r) => setTimeout(r, 20)); // the first part's check answers last
      return ok(checks("supported", "supported", "contradicts"));
    });
    const r = await callQuestionGroups({ ...base, title: "T", groups: ["first part", "second part"], counts: [2, 2], concurrency: 2, checkModel: "light", fetchImpl: f as unknown as typeof fetch });
    expect(r.leftOut.map((x) => x.question)).toEqual(["first-2", "second-2"]);
  });
  it("leaves the failed answers out first, then counts the confirmed ones beyond the number wanted as surplus", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => (isCheck(bodyOf(init)) ? ok(checks("contradicts", "supported", "supported", "supported", "supported")) : ok(written(5))));
    const r = await callQuestionGroups({ ...base, title: "T", groups: ["x"], counts: [3], checkModel: "light", fetchImpl: f as unknown as typeof fetch });
    expect(r.questions.map((q) => q.question)).toEqual(["Q1", "Q2", "Q3"]); // Q0 is out before the cut, so it does not take a place
    expect(r.leftOut).toHaveLength(1);
    expect(r.surplus).toBe(1);
  });
  it("does not check, nor ask for more, without a check model", async () => {
    const f = vi.fn(async () => ok(written(2)));
    const r = await callQuestionGroups({ ...base, title: "T", groups: ["x"], counts: [2], fetchImpl: f as unknown as typeof fetch });
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.leftOut).toHaveLength(0);
    expect(r.questions).toHaveLength(2);
  });
});

describe("choice questions, checked", () => {
  const NOTE = "## Bridge\n\nBridge là network mặc định của Docker và nó không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ IP.";
  const item = (n: number): ChoiceItem => ({
    question: `Vì sao container trên bridge không gọi nhau bằng tên được? (${n})`,
    topic: "Bridge",
    reference: "Không có DNS nội bộ.",
    source: [2],
    options: [
      { text: "Bridge không có DNS nội bộ nên chỉ gọi nhau bằng địa chỉ IP", correct: true, why: "Ghi chú nói vậy." },
      { text: "Bridge chặn mọi lưu lượng giữa các container", correct: false, why: "Lưu lượng vẫn đi được." },
      { text: "Container dùng chung network stack của máy chủ", correct: false, why: "Đó là host network." },
      { text: "Mỗi container nhận địa chỉ trong dải 10.0.0.0/8", correct: false, why: "Dải mặc định là 172.17.0.0/16." },
    ],
  });

  it("checks every item that passed the app's checks, then keeps the confirmed ones up to the number wanted", async () => {
    const asked = askedFor("choice", 2);
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const b = bodyOf(init);
      if (!isCheck(b)) return ok({ items: Array.from({ length: asked }, (_, i) => item(i)) });
      expect(b.messages[1].content).toContain('The right option: "Bridge không có DNS nội bộ');
      return ok(checks("contradicts", "supported", "supported"));
    });
    const r = await callKindGroups({ ...base, kind: "choice", title: "T", groups: [NOTE], counts: [2], checkModel: "light", fetchImpl: f as unknown as typeof fetch });
    expect(asked).toBe(3);
    expect(r.questions.map((q) => q.question)).toEqual([item(1).question, item(2).question]);
    expect(r.leftOut).toHaveLength(1);
    expect(r.dropped).toBe(0);
    expect(r.surplus).toBe(0);
  });
  it("counts as surplus a choice question that passed both checks but was not needed", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) =>
      isCheck(bodyOf(init)) ? ok(checks("supported", "supported", "supported")) : ok({ items: Array.from({ length: askedFor("choice", 2) }, (_, i) => item(i)) }),
    );
    const r = await callKindGroups({ ...base, kind: "choice", title: "T", groups: [NOTE], counts: [2], checkModel: "light", fetchImpl: f as unknown as typeof fetch });
    expect(r.questions).toHaveLength(2);
    expect([r.dropped, r.leftOut.length, r.surplus]).toEqual([0, 0, 1]);
  });
  it("never checks fill-in-the-blank questions (their answer is text of the note)", async () => {
    const f = vi.fn(async () => ok({ items: [] }));
    const r = await callKindGroups({ ...base, kind: "blank", title: "T", groups: [NOTE], counts: [2], checkModel: "light", fetchImpl: f as unknown as typeof fetch });
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.leftOut).toHaveLength(0);
  });
});
