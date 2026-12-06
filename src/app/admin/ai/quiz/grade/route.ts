import { z } from "zod";
import { aiError, aiFail, aiGuard, aiNote, aiReply, aiSignal, aiSpend } from "@/lib/ai-route";
import { AI_ERROR_TEXT } from "@/lib/ai";
import { MAX_ANSWER_CHARS, QUIZ_MAX_ITEMS, callGrades, notesForGrading, summarize, type Grade, type Item } from "@/lib/quiz";
import { describeAnswer, gradeByCode, withReadPoint } from "@/lib/quiz-kinds";
import { loadBank, recordAttempt, type AttemptItem } from "@/lib/quiz-store";

export const maxDuration = 90;
const MAX_SECONDS = 90; // keep equal to maxDuration (aiSignal ends the call a little before it)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  items: z.array(z.object({ question_id: z.string().regex(UUID), answer: z.string().max(MAX_ANSWER_CHARS) })).min(1).max(QUIZ_MAX_ITEMS),
});

/**
 * POST { note_id, items: [{ question_id, answer }] } -> a grade for each answer, plus the right answers, a score and which reminder answer
 * it looks like; the quiz is recorded. The open questions are checked by the AI; fill-in-the-blank and multiple-choice questions are
 * checked by the app itself (free, no AI). For those two the `answer` is a JSON list (the typed terms, or the numbers of the options
 * ticked). The questions, their expected answers and the passage of the note each was written from are read from the saved bank (the
 * browser sends only ids): they are the only source of truth for the grading, and the whole note is never sent. A question saved before
 * passages were kept is checked against the note (all of it if short, else the parts that fit the question), read again from the
 * database. A quiz with no open question answered takes no AI use. A question that was not answered right comes back with the passage
 * it was written from, so the note can be opened there.
 */
export async function POST(request: Request) {
  // The key is only needed when something is really sent to the model (a quiz with no open answer is checked without it).
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The answers are not valid.");
  const { note_id, items: given } = parsed.data;

  const loaded = await aiNote(note_id);
  if (!loaded.ok) return loaded.response;
  const note = loaded.note;

  let bank;
  try {
    bank = await loadBank(note.id);
  } catch (e) {
    console.error("quiz store failed", e);
    return aiFail(500, "store", "Could not read the questions. Please try again.");
  }
  const byId = new Map(bank.map((q) => [q.id, q]));
  if (given.some((it) => !byId.has(it.question_id)) || new Set(given.map((it) => it.question_id)).size !== given.length) {
    return aiFail(409, "stale_questions", "These questions are no longer saved (new ones were written). Start a new quiz.");
  }
  const qs = given.map((it) => byId.get(it.question_id)!);

  // The app checks its own kinds; the open questions go to the model together.
  const grades: Grade[] = new Array(given.length);
  const open: { i: number; item: Item }[] = [];
  qs.forEach((q, i) => {
    const coded = gradeByCode(q, given[i].answer);
    if (coded) grades[i] = coded;
    else open.push({ i, item: { question: q.question, reference: q.reference, source: q.source, answer: given[i].answer } });
  });

  let usage = { prompt: 0, completion: 0, total: 0 };
  const needsAi = open.some((o) => o.item.answer.trim() !== "");
  if (!needsAi) {
    // Nothing open was answered: nothing to grade, and no call (or cost).
    for (const o of open) grades[o.i] = { verdict: "skipped", feedback: "", reference: o.item.reference };
  } else {
    if (!g.settings.apiKey) return aiFail(503, "not_configured", AI_ERROR_TEXT.not_configured);
    // Only a quiz that is really sent to the model takes a use.
    const spent = await aiSpend(g);
    if (!spent.ok) return spent.response;
    try {
      const items = open.map((o) => o.item);
      const r = await callGrades({ ...g.settings, title: note.title, notes: notesForGrading(note.content_md, items), items, signal: aiSignal(request, MAX_SECONDS) });
      r.grades.forEach((gr, k) => (grades[open[k].i] = gr));
      usage = r.usage;
    } catch (e) {
      await spent.refund();
      return aiError(e);
    }
    await spent.record(usage.total);
  }

  const shown = grades.map((gr, i) => withReadPoint(gr, qs[i], note.content_md));
  try {
    const record: AttemptItem[] = given.map((it, i) => ({
      question_id: it.question_id,
      question: qs[i].question,
      answer: qs[i].kind === "essay" ? it.answer : describeAnswer(qs[i], it.answer),
      verdict: grades[i].verdict,
      feedback: grades[i].feedback,
      reference: grades[i].reference,
    }));
    await recordAttempt(note.id, needsAi ? "ai" : "auto", record);
  } catch (e) {
    // The grading was done and paid for: still show it, and say it was not kept.
    console.error("quiz store failed", e);
    return aiReply(200, { ok: true, grades: shown, summary: summarize(grades), usage, saved: false });
  }
  return aiReply(200, { ok: true, grades: shown, summary: summarize(grades), usage, saved: true });
}
