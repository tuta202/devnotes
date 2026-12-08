import { z } from "zod";
import { AI_ERROR_TEXT, AiError } from "@/lib/ai";
import { aiError, aiFail, aiGuard, aiNote, aiReply, aiSettings, aiSignal, aiSpend } from "@/lib/ai-route";
import type { Usage } from "@/lib/ai";
import { QUIZ_KINDS, QUIZ_MAX_CHARS, QUIZ_MIN_CHARS, allocateQuestions, callQuestionGroups, splitIntoGroups, worthReplacing, type QuizKind, type StoredQuestion } from "@/lib/quiz";
import { callKindGroups, kindCounts } from "@/lib/quiz-kinds";
import type { LeftOut } from "@/lib/quiz-check";
import { beginWriting, endWriting } from "@/lib/quiz-lock";
import { contentHash, loadBank, quizOverview, replaceKind } from "@/lib/quiz-store";
import { wordCount } from "@/lib/restructure";

// Each part of the note is written, then its answers are checked (two calls one after the other), so this is as long as Restructure's.
export const maxDuration = 120;
const MAX_SECONDS = 120; // keep equal to maxDuration (aiSignal ends the call a little before it)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  /** Which kinds to write (each is its own set of AI calls); without it, the open questions only, as before. */
  kinds: z.array(z.enum(QUIZ_KINDS)).min(1).max(QUIZ_KINDS.length).optional(),
  replace: z.boolean().optional(),
});

const KIND_LABEL: Record<QuizKind, string> = { essay: "open", blank: "fill-in-the-blank", choice: "multiple-choice" };
/** A write that was not saved on purpose (what is saved is better than what came back); the message is shown as it is. */
class Kept extends Error {}
const failText = (e: unknown) => AI_ERROR_TEXT[e instanceof AiError ? e.code : "upstream"];

/**
 * POST { note_id, kinds?, replace? } -> the AI writes the questions of that note, one set per kind asked for, and they are saved (the only
 * place a quiz calls the model to write). The kinds are open questions (the AI checks them later), fill-in-the-blank ones and multiple-choice
 * ones (the app checks those itself). Each kind is its own calls, its own checks and its own save: a kind that fails leaves the others
 * as they are, and writing one kind never touches the saved questions of another. It never replaces what is saved by accident: when a
 * kind already has questions, `replace: true` must be sent, which is what the panel's confirmation sends. A long note is written in
 * several calls, one per group of "##" sections, so every part gets questions. A new set that is much smaller than what is saved is
 * refused (the saved questions, with their history, stay). The note is read from the database with the person's own session, never
 * taken from the request. Before an open or multiple-choice question is saved, the light model (OPENAI_LIGHT_MODEL) checks its answer
 * against the passage of the note it comes from, and a question whose answer it cannot confirm is left out (`unconfirmed`, see quiz-check.ts).
 */
export async function POST(request: Request) {
  const g = await aiGuard(request);
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The request is not valid.");
  const kinds = [...new Set(parsed.data.kinds ?? (["essay"] as QuizKind[]))];

  const loaded = await aiNote(parsed.data.note_id);
  if (!loaded.ok) return loaded.response;
  const note = loaded.note;
  const text = note.content_md.trim();
  if (text.length < QUIZ_MIN_CHARS) return aiFail(422, "too_short", "This post is too short to ask questions about. Write a little more first.");
  if (text.length > QUIZ_MAX_CHARS) return aiFail(413, "too_long", `This post is ${text.length.toLocaleString("en-US")} characters; the limit for a quiz is ${QUIZ_MAX_CHARS.toLocaleString("en-US")}.`);

  if (!beginWriting(note.id)) return aiFail(409, "busy", "The questions for this post are already being written. Wait a moment, then try again.");
  try {
    const saved = await loadBank(note.id);
    const have = (k: QuizKind) => saved.filter((q) => q.kind === k).length;
    const existing = kinds.filter((k) => have(k) > 0);
    if (existing.length > 0 && !parsed.data.replace) {
      return aiFail(409, "exists", `This post already has saved ${existing.map((k) => KIND_LABEL[k]).join(" and ")} questions. Writing new ones replaces them: confirm that first.`);
    }
    // A short note is one call; a long one is cut at its "##" headings and every group gets its share of the questions.
    const groups = splitIntoGroups(text);
    const words = groups.map(wordCount);
    const counts = (k: QuizKind) => (k === "essay" ? allocateQuestions(words) : kindCounts(k, words));

    // One use of the daily allowance for each kind (each is its own calls). All taken first: if the allowance runs out partway, nothing is started.
    const spends: { kind: QuizKind; refund: () => Promise<void>; record: (tokens: number) => Promise<void> }[] = [];
    for (const kind of kinds) {
      const spent = await aiSpend(g);
      if (!spent.ok) {
        await Promise.all(spends.map((s) => s.refund()));
        return spent.response;
      }
      spends.push({ kind, refund: spent.refund, record: spent.record });
    }

    const signal = aiSignal(request, MAX_SECONDS);
    // Each kind runs its own groups a few at a time; with several kinds at once each gets a share of the concurrency.
    const concurrency = Math.max(1, Math.floor(4 / kinds.length));
    const hash = contentHash(text);
    // The model that checks the answers the AI wrote (open and multiple-choice questions) against their passage: the light one.
    const checkModel = aiSettings(g.settings.apiKey, { light: true }).model;
    type Outcome = { kind: QuizKind; wrote: number; dropped: number; surplus: number; missed: number; leftOut: LeftOut[]; tokens: number } | { kind: QuizKind; error: unknown };

    const runKind = async (kind: QuizKind): Promise<Outcome> => {
      const spend = spends.find((s) => s.kind === kind)!;
      // Filled in as each call ends (the failed ones too): the model charges for a call whether or not its answer could be used.
      const meter: Usage = { prompt: 0, completion: 0, total: 0 };
      let answered = false;
      try {
        let questions: StoredQuestion[];
        // What was written and not saved, in three counts: failed the app's own checks, failed the AI check of the answer, not needed.
        let dropped = 0;
        let surplus: number;
        let missed: number;
        let leftOut: LeftOut[];
        if (kind === "essay") {
          const made = await callQuestionGroups({ ...g.settings, title: note.title, groups, counts: counts(kind), concurrency, signal, meter, checkModel });
          questions = made.questions;
          missed = made.missed;
          leftOut = made.leftOut;
          surplus = made.surplus;
        } else {
          const made = await callKindGroups({ ...g.settings, kind, title: note.title, groups, counts: counts(kind), concurrency, signal, meter, checkModel });
          questions = made.questions;
          dropped = made.dropped;
          surplus = made.surplus;
          missed = made.missed;
          leftOut = made.leftOut;
        }
        answered = true; // at least one part was written: the money is spent whatever happens next
        const want = counts(kind).reduce((n, c) => n + c, 0);
        if (questions.length === 0) throw new AiError("bad_output", "no usable questions");
        if (!worthReplacing(questions.length, want, have(kind))) {
          return { kind, error: new Kept(`The AI wrote only ${questions.length} ${KIND_LABEL[kind]} questions, fewer than the ${have(kind)} saved ones, so the saved questions were kept. Please try again.`) };
        }
        // A result with parts missing may fill an empty kind (better some questions than none) but never replaces saved questions that cover the whole post.
        if (missed > 0 && have(kind) > 0) {
          return { kind, error: new Kept(`${missed} of the ${groups.length} parts of the post could not be written, so the saved ${KIND_LABEL[kind]} questions were kept. Please try again.`) };
        }
        await replaceKind(note.id, kind, hash, questions);
        return { kind, wrote: questions.length, dropped, surplus, missed, leftOut, tokens: meter.total };
      } catch (e) {
        // when no call gave an answer at all, the use is given back
        if (!answered) await spend.refund();
        return { kind, error: e };
      } finally {
        // what the calls cost, whichever way it went
        if (meter.total > 0) await spend.record(meter.total);
      }
    };

    const outcomes = await Promise.all(kinds.map(runKind));
    const done = outcomes.filter((o): o is Extract<Outcome, { wrote: number }> => "wrote" in o);
    const failed = outcomes.filter((o): o is Extract<Outcome, { error: unknown }> => "error" in o);

    if (done.length === 0) {
      const first = failed[0]?.error;
      if (first instanceof Error && first.message.startsWith("quiz store")) throw first;
      if (first instanceof AiError && first.message === "no usable questions") return aiFail(502, "bad_output", `The AI did not produce any usable ${KIND_LABEL[failed[0].kind]} questions. Please try again.`);
      if (first instanceof AiError) return aiError(first);
      return aiFail(502, "bad_output", first instanceof Error ? first.message : "The AI did not produce any questions. Please try again.");
    }

    const usage = { prompt: 0, completion: 0, total: done.reduce((n, o) => n + o.tokens, 0) };
    return aiReply(200, {
      ok: true,
      wrote: done.reduce((n, o) => n + o.wrote, 0),
      // `leftOut`: the questions the check left out, with their answer, the reason and the passage: shown once in the panel, never saved.
      perKind: Object.fromEntries(done.map((o) => [o.kind, { wrote: o.wrote, dropped: o.dropped, surplus: o.surplus, missed: o.missed, unconfirmed: o.leftOut.length, leftOut: o.leftOut }])),
      failed: Object.fromEntries(failed.map((o) => [o.kind, o.error instanceof AiError ? (o.error.message === "no usable questions" ? `No usable ${KIND_LABEL[o.kind]} questions came back.` : failText(o.error)) : o.error instanceof Kept ? o.error.message : "Could not save them."])),
      overview: { ...(await quizOverview(note.id, note.content_md)), generating: false },
      usage,
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("quiz store")) {
      console.error("quiz store failed", e);
      return aiFail(500, "store", "Could not read or save the questions. Please try again.");
    }
    return aiError(e);
  } finally {
    endWriting(note.id);
  }
}
