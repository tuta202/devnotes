import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AiLeft } from "@/components/ai-left";
import { reportAiLeft, subscribeAiLeft } from "@/lib/ai-left";
import { post } from "@/components/quiz/quiz-api";

const html = (left: number | null, limit?: number | null) =>
  renderToStaticMarkup(createElement(AiLeft, { left, limit }));

describe("AiLeft", () => {
  it("shows nothing for the owner of the site (no limit)", () => {
    expect(html(null)).toBe("");
  });
  it("says N of M, plainly, while there is room", () => {
    const h = html(7, 10);
    expect(h).toContain("7 of 10 AI uses left today.");
    expect(h).not.toContain("midnight");
    expect(h).toContain('data-ai-left="7"');
  });
  it("without a known allowance still says how many", () => {
    expect(html(3)).toContain("3 AI uses left today.");
  });
  it("warns in words at the last use, with when it resets", () => {
    const h = html(1, 10);
    expect(h).toContain("1 of 10 AI use left today.");
    expect(h).toContain("midnight (Vietnam time)");
    expect(h).toContain("text-warning-fg");
  });
  it("says none is left, not '0 of'", () => {
    const h = html(0, 5);
    expect(h).toContain("No AI uses left today (all 5 used).");
    expect(h).toContain("midnight (Vietnam time)");
    expect(h).toContain("text-warning-fg");
  });
  it("uses no em dash", () => {
    expect(html(0, 5) + html(1, 5) + html(4, 5)).not.toContain("—");
  });
});

describe("reportAiLeft", () => {
  it("passes whole numbers on, never below zero, and ignores what is not a count", () => {
    const heard: number[] = [];
    const stop = subscribeAiLeft((n) => heard.push(n));
    reportAiLeft(4);
    reportAiLeft(-2);
    reportAiLeft(2.9);
    reportAiLeft(null);
    reportAiLeft(undefined);
    reportAiLeft("3");
    reportAiLeft(Number.NaN);
    stop();
    reportAiLeft(9);
    expect(heard).toEqual([4, 0, 2]);
  });
});

describe("the 429 for an allowance of zero", () => {
  it("is not an 'ran out today' message, so nothing is promised to come back", async () => {
    // aiSpend only adds left:0 when there is an allowance that ran out; see src/lib/ai-route.ts
    const src = (await import("node:fs")).readFileSync("src/lib/ai-route.ts", "utf8");
    expect(src).toContain("...(r.limit ? { left: 0 } : {})");
    expect(src).not.toContain("come back tomorrow");
  });
});

describe("post() keeps the count in step", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (body: object, status = 200) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );

  it("reports left from a good answer", async () => {
    answer({ ok: true, left: 5 });
    const heard: number[] = [];
    const stop = subscribeAiLeft((n) => heard.push(n));
    const r = await post("/x", {}, new AbortController().signal);
    stop();
    expect(r.ok).toBe(true);
    expect(heard).toEqual([5]);
  });
  it("reports zero when the allowance is used up (429)", async () => {
    answer(
      {
        ok: false,
        code: "limit",
        error: "You have used your 3 AI uses for today.",
        left: 0,
      },
      429,
    );
    const heard: number[] = [];
    const stop = subscribeAiLeft((n) => heard.push(n));
    const r = await post("/x", {}, new AbortController().signal);
    stop();
    expect(r).toMatchObject({ ok: false, code: "limit" });
    expect(heard).toEqual([0]);
  });
  it("reports nothing when the answer has no count (a free call, or the owner)", async () => {
    answer({ ok: true });
    const heard: number[] = [];
    const stop = subscribeAiLeft((n) => heard.push(n));
    await post("/x", {}, new AbortController().signal);
    stop();
    expect(heard).toEqual([]);
  });
});
