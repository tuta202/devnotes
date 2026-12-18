"use client";

import type { Usage } from "@/lib/ai";
import { QUIZ_KINDS, type QuizKind } from "@/lib/quiz";
import type { LeftOut } from "@/lib/quiz-check";
import type { QuizOverview } from "@/lib/quiz-store";
import type { ReviewGrade } from "@/lib/review";
import { reportAiLeft } from "@/lib/ai-left";

export type Summary = { points: number; total: number; percent: number; suggestion: ReviewGrade | null };
/**
 * What a write run reports for one kind: how many were saved, and what was written but not saved, in three separate counts: `dropped`
 * failed the app's own checks, `unconfirmed` (listed in `leftOut`) failed the AI check of the answer, `surplus` passed but was not needed.
 */
export type KindReport = { wrote: number; dropped: number; surplus?: number; missed?: number; unconfirmed?: number; leftOut?: LeftOut[] };
export type WriteNote = { text: string; tone: "warning" | "info" };
/** A question the check left out, with its kind: shown once after writing, never saved (closing the panel forgets it). */
export type LeftOutItem = LeftOut & { kind: QuizKind };
export type WriteReport = { wrote: number; perKind?: Partial<Record<QuizKind, KindReport>>; failed?: Partial<Record<QuizKind, string>>; overview: QuizOverview; usage: Usage };

export const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function post<T>(path: string, body: object, signal: AbortSignal): Promise<{ ok: true; data: T } | { ok: false; error: string; code?: string }> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    const json = (await res.json().catch(() => null)) as (({ ok: true } & T) | { ok: false; error?: string; code?: string }) & { left?: number | null } | null;
    // Every AI answer says how many uses are left now; the places that show the count follow it.
    if (json) reportAiLeft(json.left);
    if (!json || !json.ok) return { ok: false, error: (json && !json.ok && json.error) || "Something went wrong. Please try again.", code: (json && !json.ok && json.code) || undefined };
    return { ok: true, data: json as T };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return { ok: false, error: "" };
    return { ok: false, error: "Could not reach the server. Please try again." };
  }
}

export type Written = Awaited<ReturnType<typeof post<WriteReport>>>;

const KIND_WORD: Record<QuizKind, string> = { essay: "open", blank: "fill-in-the-blank", choice: "multiple-choice" };
export function describeWrite(r: Pick<WriteReport, "perKind" | "failed">): WriteNote[] {
  const notes: WriteNote[] = [];
  const warn = (text: string) => notes.push({ text, tone: "warning" });
  // Kind by kind in the order of the picker, each with its counts in the order they happen: bad ones out first, then the extra cut.
  for (const k of QUIZ_KINDS) {
    const v = r.perKind?.[k];
    if (!v) continue;
    const some = (n: number) => plural(n, "suggested " + KIND_WORD[k] + " question");
    if (v.dropped > 0) warn(`${some(v.dropped)} ${v.dropped === 1 ? "was" : "were"} left out because ${v.dropped === 1 ? "it" : "they"} did not match the post closely enough.`);
    if (v.unconfirmed) warn(`${some(v.unconfirmed)} ${v.unconfirmed === 1 ? "was" : "were"} left out because a check could not confirm ${v.unconfirmed === 1 ? "its answer" : "their answers"} from the post.`);
    if (v.surplus) notes.push({ text: `${plural(v.surplus, "good " + KIND_WORD[k] + " question")} ${v.surplus === 1 ? "was" : "were"} not needed: the AI is asked for a few more than are kept, so there is enough left after the checks.`, tone: "info" });
    if (v.missed) warn(`${plural(v.missed, "part")} of the post got no ${KIND_WORD[k]} questions because the AI could not write them. The rest were saved; writing again replaces the whole set.`);
  }
  for (const [k, v] of Object.entries(r.failed ?? {}) as [QuizKind, string][]) warn(`The ${KIND_WORD[k]} questions were not written: ${v}`);
  return notes;
}

export const leftOutOf = (r: Pick<WriteReport, "perKind">): LeftOutItem[] => QUIZ_KINDS.flatMap((k) => (r.perKind?.[k]?.leftOut ?? []).map((x) => ({ ...x, kind: k })));

/**
 * Questions being written from this browser tab, by note. Closing the window does not stop them (the server finishes and saves), so a
 * panel opened again for the same note attaches to the run instead of offering to start another one.
 */
export const writingNow = new Map<string, { abort: AbortController; done: Promise<Written> }>();
/** How often a panel asks the server whether a run started elsewhere (another window, a page that was reloaded) has finished. */
export const POLL_MS = 4000;
