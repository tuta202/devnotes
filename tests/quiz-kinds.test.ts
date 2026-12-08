import { describe, expect, it, vi } from "vitest";
import { labelBlocks } from "@/lib/quiz";
import {
  BLANK_MARK,
  KIND_SIZING,
  OVERASK,
  anchorFor,
  answerMatches,
  askedFor,
  callKindGroups,
  decodeAnswer,
  describeAnswer,
  gradeByCode,
  isAnswered,
  kindCounts,
  normalize,
  overlap,
  plain,
  processBlank,
  processChoice,
  publicQuestion,
  shuffled,
  validHide,
  withReadPoint,
  type BlankItem,
  type ChoiceItem,
} from "@/lib/quiz-kinds";

const NOTE = `## Bridge

Bridge là network mặc định của Docker và nó không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ IP.

Mỗi container trên bridge mặc định nhận một địa chỉ IP riêng trong dải mạng 172.17.0.0/16 của docker0.

## Host

Với **host network** container dùng chung network stack của máy chủ nên không cần publish port.

\`\`\`sh
docker run --network host nginx
\`\`\``;
const L = labelBlocks(NOTE); // [#1] ## Bridge · [#2] DNS sentence · [#3] IP range · [#4] ## Host · [#5] host network · [#6] code
const Q2 = "Bridge là network mặc định của Docker và nó không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ IP.";
const Q5 = "Với host network container dùng chung network stack của máy chủ nên không cần publish port.";

const blank = (over: Partial<BlankItem> = {}): BlankItem => ({ source: 2, quote: Q2, hide: ["DNS nội bộ"], why: "the defining property", score: 5, topic: "Bridge", ...over });

describe("text helpers", () => {
  it("normalizes case, accents, punctuation and spacing", () => {
    expect(normalize("  Địa  chỉ IP! ")).toBe("dia chi ip");
    expect(normalize("TCP/IP")).toBe("tcp ip");
    expect(normalize("C#")).toBe("c#");
  });
  it("takes Markdown marks off a passage", () => {
    expect(plain("Với **host network** và `docker0`, xem [tài liệu](http://x)")).toBe("Với host network và docker0, xem tài liệu");
  });
  it("accepts an answer in other case, without accents, with other spacing or punctuation", () => {
    expect(answerMatches("dns noi bo", "DNS nội bộ")).toBe(true);
    expect(answerMatches("DNS-nội-bộ", "DNS nội bộ")).toBe(true);
    expect(answerMatches("tcp/ip", "TCP IP")).toBe(true);
    expect(answerMatches("  Overlay ", "overlay")).toBe(true);
  });
  it("forgives one typo in a longer answer but not in a short one, and never an empty answer", () => {
    expect(answerMatches("overlya", "overlay")).toBe(false); // two letters swapped is two edits
    expect(answerMatches("overlai", "overlay")).toBe(true);
    expect(answerMatches("dnz", "dns")).toBe(false);
    expect(answerMatches("host", "bridge")).toBe(false);
    expect(answerMatches("", "dns")).toBe(false);
    expect(answerMatches("dns", "")).toBe(false);
  });
  it("measures how much of an option is backed by a passage", () => {
    expect(overlap("Bridge không có DNS nội bộ", "Bridge là network mặc định, nó không có DNS nội bộ")).toBe(1);
    expect(overlap("Container dùng chung network stack", "Bridge không có DNS")).toBeLessThan(0.4);
  });
});

describe("what is worth hiding", () => {
  it("accepts terms and numbers", () => {
    for (const ok of ["DNS nội bộ", "host network", "172.17.0.0/16", "--network host", "TTL", "docker0"]) expect(validHide(ok)).toBe(true);
  });
  it("refuses filler words, single characters, punctuation and long clauses", () => {
    for (const bad of ["của", "the", "is", "và", "a", "5", "—", "", "một câu rất dài gồm nhiều từ không phải là một thuật ngữ"]) expect(validHide(bad)).toBe(false);
  });
});

describe("processBlank", () => {
  it("builds the sentence with the blank itself, and keeps the sentence as the reference", () => {
    const r = processBlank([blank()], L, 5);
    expect(r.kept).toBe(1);
    const q = r.questions[0];
    expect(q.kind).toBe("blank");
    expect(q.question).toBe("Bridge là network mặc định của Docker và nó không có _____ nên container chỉ gọi nhau bằng địa chỉ IP.");
    expect(q.question).not.toContain("DNS nội bộ");
    expect(q.data).toEqual({ answers: ["DNS nội bộ"] });
    expect(q.reference).toBe(Q2);
    expect(q.source).toContain("## Bridge");
    expect(q.source).toContain("Bridge là network mặc định");
    expect(BLANK_MARK).toBe("_____");
  });
  it("hides two terms in the order they appear in the sentence, whatever order the model listed them", () => {
    const r = processBlank([blank({ hide: ["địa chỉ IP", "DNS nội bộ"] })], L, 5);
    expect(r.questions[0].question).toBe("Bridge là network mặc định của Docker và nó không có _____ nên container chỉ gọi nhau bằng _____.");
    expect(r.questions[0].data).toEqual({ answers: ["DNS nội bộ", "địa chỉ IP"] });
  });
  it("copes with Markdown in the passage: the quote and the hidden term are matched on the plain text", () => {
    const r = processBlank([blank({ source: 5, quote: Q5, hide: ["host network"], score: 4 })], L, 5);
    expect(r.kept).toBe(1);
    expect(r.questions[0].question).toBe("Với _____ container dùng chung network stack của máy chủ nên không cần publish port.");
    expect(r.questions[0].data).toEqual({ answers: ["host network"] });
  });
  it("drops what it cannot trust, and says how many", () => {
    const bad: BlankItem[] = [
      blank({ quote: "Một câu mà ghi chú không hề có, viết ra cho đủ độ dài tối thiểu." }), // not in the passage
      blank({ source: 99 }), // no such passage
      blank({ source: 6, quote: "docker run --network host nginx" }), // a code block
      blank({ hide: ["không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ"] }), // a clause, not a term
      blank({ hide: ["của"] }), // a filler word
      blank({ hide: ["xyz"] }), // not in the quote
      blank({ source: 5, quote: Q5, hide: ["network"] }), // "network" is twice in the sentence: the other copy would give the answer away
      blank({ hide: [] }),
      blank({ hide: ["DNS", "nội bộ", "container"] }), // three
      blank({ hide: ["DNS nội bộ", "DNS"] }), // overlapping
      blank({ score: 2 }), // the model itself says it is a side detail
      blank({ quote: "Bridge là network" }), // too short to be a sentence
    ];
    const r = processBlank([...bad, blank()], L, 20);
    expect(r.kept).toBe(1);
    expect(r.dropped).toBe(bad.length);
  });
  it("counts the items that failed a check apart from the good ones that were not needed", () => {
    const r = processBlank([blank(), blank({ hide: [] }), blank({ source: 5, quote: Q5, hide: ["host network"] })], L, 1);
    expect(r.kept).toBe(1);
    expect(r.dropped).toBe(1); // no term to hide
    expect(r.surplus).toBe(1); // a good one, cut only because one was wanted
  });
  it("does not keep the same sentence or the same answer twice", () => {
    const r = processBlank([blank(), blank({ hide: ["địa chỉ IP"] }), blank()], L, 20);
    expect(r.kept).toBe(1);
  });
  it("ranks by the model's score, with a bonus for a term the author emphasised, and keeps the best in the order of the note", () => {
    const items = [blank({ score: 4 }), blank({ source: 5, quote: Q5, hide: ["host network"], score: 4 })];
    const one = processBlank(items, L, 1);
    expect(one.questions[0].data).toEqual({ answers: ["host network"] }); // **host network** is bold in the note
    const both = processBlank(items, L, 2);
    expect(both.questions.map((q) => q.reference)).toEqual([Q2, Q5]); // back in the order of the note
  });
});

const good = (over: Partial<ChoiceItem> = {}): ChoiceItem => ({
  question: "Vì sao hai container trên bridge mặc định không gọi nhau bằng tên được?",
  topic: "Bridge mặc định",
  reference: "Bridge mặc định không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ IP.",
  source: [2],
  options: [
    { text: "Bridge mặc định không có DNS nội bộ nên chỉ gọi nhau bằng địa chỉ IP", correct: true, why: "Ghi chú nói bridge không có DNS nội bộ." },
    { text: "Bridge mặc định chặn mọi lưu lượng giữa các container", correct: false, why: "Lưu lượng vẫn đi được, chỉ thiếu phân giải tên." },
    { text: "Container trên bridge phải dùng chung network stack của máy chủ", correct: false, why: "Đó là đặc điểm của host network, không phải bridge." },
    { text: "Mỗi container nhận địa chỉ trong dải 10.0.0.0/8", correct: false, why: "Dải mặc định của docker0 là 172.17.0.0/16." },
  ],
  ...over,
});
const withOptions = (f: (o: ChoiceItem["options"]) => ChoiceItem["options"]) => good({ options: f(good().options.map((o) => ({ ...o }))) });

describe("processChoice", () => {
  it("keeps a good question with its source and four options, and shuffles the options without losing which are right", () => {
    const r = processChoice([good()], L, 5, () => 0);
    expect(r.kept).toBe(1);
    const q = r.questions[0];
    expect(q.kind).toBe("choice");
    const options = (q.data as { options: { text: string; correct: boolean; why: string }[] }).options;
    expect(options).toHaveLength(4);
    expect(options.filter((o) => o.correct).map((o) => o.text)).toEqual(["Bridge mặc định không có DNS nội bộ nên chỉ gọi nhau bằng địa chỉ IP"]);
    expect(options[3].text).toBe(good().options[0].text); // random() = 0 moves the first to the end
    expect(q.source).toContain("## Bridge");
  });
  it("accepts two correct options", () => {
    const two = withOptions((o) => {
      o[1] = { text: "Chỉ gọi nhau được bằng địa chỉ IP của container", correct: true, why: "Cũng là điều ghi chú nói." };
      return o;
    });
    expect(processChoice([two], L, 5).kept).toBe(1);
  });
  it("drops a question that is not exactly four options with one or two right", () => {
    expect(processChoice([withOptions((o) => o.slice(0, 3))], L, 5).kept).toBe(0);
    expect(processChoice([withOptions((o) => o.map((x) => ({ ...x, correct: false })))], L, 5).kept).toBe(0);
    expect(processChoice([withOptions((o) => o.map((x) => ({ ...x, correct: true })))], L, 5).kept).toBe(0);
    const three = withOptions((o) => o.map((x, i) => ({ ...x, correct: i < 3 })));
    expect(processChoice([three], L, 5).kept).toBe(0);
  });
  it("drops duplicate options, 'all of the above' and options that quote the passage marks", () => {
    expect(processChoice([withOptions((o) => { o[2].text = o[1].text; return o; })], L, 5).kept).toBe(0);
    expect(processChoice([withOptions((o) => { o[3].text = "Tất cả các đáp án trên"; return o; })], L, 5).kept).toBe(0);
    expect(processChoice([withOptions((o) => { o[3].text = "None of the above"; return o; })], L, 5).kept).toBe(0);
    expect(processChoice([withOptions((o) => { o[3].text = "Xem đoạn [#3]"; return o; })], L, 5).kept).toBe(0);
  });
  it("drops a question whose distractor has no explanation of why it is wrong", () => {
    expect(processChoice([withOptions((o) => { o[1].why = ""; return o; })], L, 5).kept).toBe(0);
  });
  it("drops a question whose right option is not backed by the passage it names", () => {
    const invented = withOptions((o) => { o[0].text = "Bridge dùng giao thức VXLAN để mã hóa lưu lượng giữa các máy chủ"; return o; });
    expect(processChoice([invented], L, 5).kept).toBe(0);
  });
  it("drops a question whose distractor is a sentence of the passage (it would be true)", () => {
    const copy = withOptions((o) => {
      o[1].text = "nó không có DNS nội bộ nên container chỉ gọi nhau bằng địa chỉ IP"; // word for word in passage 2
      return o;
    });
    expect(processChoice([copy], L, 5).kept).toBe(0);
    // a sentence from ANOTHER passage is a fine distractor: true elsewhere, wrong here
    const elsewhere = withOptions((o) => {
      o[1].text = "Mỗi container trên bridge mặc định nhận một địa chỉ IP riêng trong dải mạng 172.17.0.0/16 của docker0.";
      return o;
    });
    expect(processChoice([elsewhere], L, 5).kept).toBe(1);
  });
  it("uses the best passages when the model names none that exist", () => {
    expect(processChoice([good({ source: [99] })], L, 5).kept).toBe(1);
  });
  it("keeps at most the number wanted, and does not repeat a question", () => {
    expect(processChoice([good(), good({ question: "Một câu hỏi khác về bridge mặc định?" })], L, 1).kept).toBe(1);
    expect(processChoice([good(), good()], L, 5).kept).toBe(1);
  });
  it("checks every item before cutting to the number wanted, and counts the failed ones apart from the good ones not needed", () => {
    const bad = { ...withOptions((o) => o.slice(0, 3)), question: "Câu thứ ba về bridge mặc định?" }; // three options; after the one wanted, so it used to be cut unchecked
    const r = processChoice([good(), good({ question: "Một câu hỏi khác về bridge mặc định?" }), bad], L, 1);
    expect(r.kept).toBe(1);
    expect(r.dropped).toBe(1);
    expect(r.surplus).toBe(1);
  });
  it("shuffles by the random function it is given", () => {
    expect(shuffled([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
    expect(shuffled([1, 2, 3, 4], () => 0.999)).toEqual([1, 2, 3, 4]);
    expect(shuffled([1, 2, 3])).toHaveLength(3);
  });
});

describe("checking a fill-in-the-blank answer", () => {
  const bq = { kind: "blank" as const, data: { answers: ["DNS nội bộ", "địa chỉ IP"] }, reference: Q2 };
  it("is correct when every blank is right, however it is typed", () => {
    const g = gradeByCode(bq, JSON.stringify(["dns noi bo", "Dia chi ip"]))!;
    expect(g.verdict).toBe("correct");
    expect(g.detail).toEqual({ kind: "blank", blanks: [{ given: "dns noi bo", expected: "DNS nội bộ", ok: true }, { given: "Dia chi ip", expected: "địa chỉ IP", ok: true }] });
  });
  it("is partly right when some are, not quite when none are, skipped when nothing is typed", () => {
    expect(gradeByCode(bq, JSON.stringify(["DNS nội bộ", "mạng"]))!.verdict).toBe("partial");
    expect(gradeByCode(bq, JSON.stringify(["x", "y"]))!.verdict).toBe("wrong");
    expect(gradeByCode(bq, JSON.stringify(["", " "]))!.verdict).toBe("skipped");
    expect(gradeByCode(bq, "[]")!.verdict).toBe("skipped");
    expect(gradeByCode(bq, "not json")!.verdict).toBe("skipped");
  });
  it("pads missing blanks and ignores extra ones and values of the wrong type", () => {
    expect(gradeByCode(bq, JSON.stringify(["DNS nội bộ"]))!.verdict).toBe("partial");
    expect(gradeByCode(bq, JSON.stringify(["DNS nội bộ", "địa chỉ IP", "extra"]))!.verdict).toBe("correct");
    expect(gradeByCode(bq, JSON.stringify([5, { a: 1 }]))!.verdict).toBe("skipped");
  });
});

describe("checking a multiple-choice answer", () => {
  const options = [
    { text: "A", correct: true, why: "because a" },
    { text: "B", correct: false, why: "b is wrong" },
    { text: "C", correct: true, why: "because c" },
    { text: "D", correct: false, why: "d is wrong" },
  ];
  const cq = { kind: "choice" as const, data: { options }, reference: "A and C" };
  const verdict = (picked: number[]) => gradeByCode(cq, JSON.stringify(picked))!.verdict;
  it("is correct for exactly the right options", () => expect(verdict([0, 2])).toBe("correct"));
  it("is partly right for right options only, but not all of them", () => expect(verdict([2])).toBe("partial"));
  it("is not quite when a wrong option is ticked, even with the right ones", () => {
    expect(verdict([1])).toBe("wrong");
    expect(verdict([0, 2, 3])).toBe("wrong");
  });
  it("is skipped when nothing is ticked, and ignores numbers that are not options", () => {
    expect(verdict([])).toBe("skipped");
    expect(verdict([9, -1])).toBe("skipped");
    expect(gradeByCode(cq, "oops")!.verdict).toBe("skipped");
  });
  it("says what was ticked, what was missed and why, for the result screen", () => {
    const g = gradeByCode(cq, JSON.stringify([1, 2]))!;
    expect(g.detail).toEqual({ kind: "choice", options: options.map((o, i) => ({ ...o, picked: i === 1 || i === 2 })) });
    expect(g.feedback).toContain("“B” is not right: b is wrong");
    const p = gradeByCode(cq, JSON.stringify([0]))!;
    expect(p.verdict).toBe("partial");
    expect(p.feedback).toContain("“C” is also right");
  });
  it("is null for an open question (the AI or the person checks those)", () => {
    expect(gradeByCode({ kind: "essay", data: {}, reference: "r" }, "anything")).toBeNull();
    expect(gradeByCode({ kind: "blank", data: {}, reference: "r" }, "[]")).toBeNull();
  });
});

describe("answers on the wire", () => {
  const bq = { kind: "blank" as const, data: { answers: ["a", "b"] } };
  const cq = { kind: "choice" as const, data: { options: [{ text: "x", correct: true, why: "" }, { text: "y", correct: false, why: "" }, { text: "z", correct: false, why: "" }, { text: "w", correct: false, why: "" }] } };
  it("decodes the typed terms and the ticked options, and sanitises them", () => {
    expect(decodeAnswer(bq, JSON.stringify(["one"]))).toEqual(["one", ""]);
    expect(decodeAnswer(cq, JSON.stringify([2, 0, 2, 7, "1"]))).toEqual([0, 2]);
    expect(decodeAnswer(cq, "{}")).toEqual([]);
    expect(decodeAnswer({ kind: "essay", data: {} }, "x")).toEqual([]);
  });
  it("describes an answer as text for the record of a quiz", () => {
    expect(describeAnswer(bq, JSON.stringify(["one", " two "]))).toBe("one | two");
    expect(describeAnswer(cq, JSON.stringify([0, 2]))).toBe("x | z");
    expect(describeAnswer({ kind: "essay", data: {} }, "my answer")).toBe("my answer");
  });
  it("knows whether anything was answered", () => {
    expect(isAnswered({ kind: "essay", data: {} }, "  ")).toBe(false);
    expect(isAnswered({ kind: "essay", data: {} }, "a")).toBe(true);
    expect(isAnswered(bq, JSON.stringify(["", " "]))).toBe(false);
    expect(isAnswered(bq, JSON.stringify(["", "b"]))).toBe(true);
    expect(isAnswered(cq, "[]")).toBe(false);
    expect(isAnswered(cq, "[1]")).toBe(true);
  });
});

describe("what the browser is given before it answers", () => {
  it("never includes which option is right or what is hidden", () => {
    const choice = publicQuestion({ id: "c", kind: "choice", question: "Q?", topic: "t", data: { options: [{ text: "x", correct: true, why: "secret why" }, { text: "y", correct: false, why: "w" }] } });
    expect(choice).toEqual({ id: "c", kind: "choice", question: "Q?", topic: "t", options: ["x", "y"] });
    expect(JSON.stringify(choice)).not.toContain("secret");
    const blankQ = publicQuestion({ id: "b", kind: "blank", question: `a ${BLANK_MARK} b`, topic: "t", data: { answers: ["hidden term"] } });
    expect(blankQ).toEqual({ id: "b", kind: "blank", question: "a _____ b", topic: "t", blanks: 1 });
    expect(JSON.stringify(blankQ)).not.toContain("hidden term");
    expect(publicQuestion({ id: "e", kind: "essay", question: "Q", topic: "", data: {} })).toEqual({ id: "e", kind: "essay", question: "Q", topic: "" });
  });
});

describe("where a question came from", () => {
  it("gives the id of the heading the passage is under", () => {
    expect(anchorFor("## Bridge\n\nBridge là network mặc định.", NOTE)).toBe("bridge");
    expect(anchorFor("## Host\n\nVới host network", NOTE)).toBe("host");
  });
  it("gives nothing when the passage is under no ## heading or the heading is gone", () => {
    expect(anchorFor("Một đoạn mở bài không có tiêu đề.", NOTE)).toBeNull();
    expect(anchorFor("## Overlay\n\nx", NOTE)).toBeNull();
  });
  it("hands the passage and its heading to a question that was not answered right, and only to those", () => {
    const g = { verdict: "wrong" as const, feedback: "", reference: "r" };
    const q = { source: "## Bridge\n\nBridge là network mặc định." };
    expect(withReadPoint(g, q, NOTE)).toEqual({ ...g, source: q.source, anchor: "bridge" });
    expect(withReadPoint({ ...g, verdict: "correct" }, q, NOTE)).toEqual({ ...g, verdict: "correct" });
    expect(withReadPoint(g, { source: "" }, NOTE)).toEqual(g); // saved before passages were kept
  });
});

describe("sizes", () => {
  it("asks for more blank items than are wanted, then keeps the best", () => {
    expect(askedFor("blank", 10)).toBe(Math.ceil(10 * OVERASK.blank));
    expect(OVERASK.blank).toBeGreaterThan(1);
  });
  it("gives about one blank per 80 words and one choice per 140, within limits", () => {
    expect(kindCounts("blank", [800])).toEqual([10]);
    expect(kindCounts("blank", [10])).toEqual([KIND_SIZING.blank.min]);
    expect(kindCounts("choice", [100_000])).toEqual([KIND_SIZING.choice.max]);
    expect(kindCounts("choice", [])).toEqual([]);
  });
});

describe("callKindGroups", () => {
  const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  const ok = (content: unknown) => reply({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }], usage: { prompt_tokens: 5, completion_tokens: 7, total_tokens: 12 } });
  const base = { apiKey: "k", model: "m" };
  const bodyOf = (init: RequestInit) => JSON.parse(String(init.body)) as { messages: { content: string }[]; response_format: { json_schema: { name: string } } };

  it("asks for more blank items than wanted, keeps the good ones, and counts what it dropped", async () => {
    const f = vi.fn(async () => ok({ items: [blank(), blank({ quote: "Một câu mà ghi chú không hề có, viết ra cho đủ độ dài tối thiểu." })] }));
    const r = await callKindGroups({ ...base, kind: "blank", title: "T", groups: [NOTE], counts: [2], fetchImpl: f as unknown as typeof fetch });
    expect(r.questions).toHaveLength(1);
    expect(r.dropped).toBe(1);
    expect(r.usage.total).toBe(12);
    const b = bodyOf((f.mock.calls[0] as unknown as [string, RequestInit])[1]);
    expect(b.response_format.json_schema.name).toBe("quiz_blanks");
    expect(b.messages[1].content).toContain(`<count>${askedFor("blank", 2)}</count>`);
    expect(b.messages[0].content).toContain("KEY TERM");
  });
  it("writes choice questions with the choice instructions", async () => {
    const f = vi.fn(async () => ok({ items: [good()] }));
    const r = await callKindGroups({ ...base, kind: "choice", title: "T", groups: [NOTE], counts: [1], fetchImpl: f as unknown as typeof fetch });
    expect(r.questions).toHaveLength(1);
    const b = bodyOf((f.mock.calls[0] as unknown as [string, RequestInit])[1]);
    expect(b.response_format.json_schema.name).toBe("quiz_choices");
    expect(b.messages[0].content).toContain("DISTRACTORS");
  });
  it("is not an error when nothing usable comes back: the caller gets an empty list", async () => {
    const f = vi.fn(async () => ok({ items: [] }));
    const r = await callKindGroups({ ...base, kind: "blank", title: "T", groups: [NOTE], counts: [2], fetchImpl: f as unknown as typeof fetch });
    expect(r.questions).toEqual([]);
  });
  it("fails when every call fails (each tried twice)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = vi.fn(async () => new Response("{}", { status: 500 }));
    await expect(callKindGroups({ ...base, kind: "blank", title: "T", groups: [NOTE], counts: [2], fetchImpl: bad as unknown as typeof fetch })).rejects.toBeDefined();
    expect(bad).toHaveBeenCalledTimes(2);
  });
  it("keeps the parts that worked when one part keeps failing, and counts it as missed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn(async (_u: string, init: RequestInit) => (bodyOf(init).messages[1].content.includes("<part>2 of 2</part>") ? new Response("{}", { status: 500 }) : ok({ items: [blank()] })));
    const r = await callKindGroups({ ...base, kind: "blank", title: "T", groups: [NOTE, NOTE], counts: [1, 1], fetchImpl: f as unknown as typeof fetch });
    expect(r.questions).toHaveLength(1);
    expect(r.missed).toBe(1);
  });
});
