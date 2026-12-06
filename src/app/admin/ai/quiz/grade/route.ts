import { z } from "zod";
import { aiError, aiFail, aiGuard, aiNote, aiReply, aiSignal, aiSpend } from "@/lib/ai-route";
import { AI_ERROR_TEXT } from "@/lib/ai";
import { MAX_ANSWER_CHARS, QUIZ_MAX_ITEMS, callGrades, notesForGrading, summarize, type Grade, type Item } from "@/lib/quiz";
import { loadBank, recordAttempt, type AttemptItem } from "@/lib/quiz-store";

export const maxDuration = 90;
const MAX_SECONDS = 90; // keep equal to maxDuration (aiSignal ends the call a little before it)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  items: z.array(z.object({ question_id: z.string().regex(UUID), answer: z.string().max(MAX_ANSWER_CHARS) })).min(1).max(QUIZ_MAX_ITEMS),
});

/**
 * POST { note_id, items: [{ question_id, answer }] } -> a grade and feedback for each answer, plus the right answers, a score
 * and which reminder answer it looks like; the quiz is recorded. The questions, their expected answers and the passage of the
 * note each was written from are read from the saved bank (the browser sends only ids): they are the only source of truth for
 * the grading, and the whole note is never sent. A question saved before passages were kept is checked against the note
 * (all of it if short, else the parts that fit the question), read again from the database.
 */
export async function POST(request: Request) {
  // The key is only needed when something is really sent to the model (a quiz with every answer empty is graded without it).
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
  const items: Item[] = given.map((it) => {
    const q = byId.get(it.question_id)!;
    return { question: q.question, reference: q.reference, source: q.source, answer: it.answer };
  });

  let grades: Grade[];
  let usage = { prompt: 0, completion: 0, total: 0 };
  if (items.every((it) => it.answer.trim() === "")) {
    // Nothing answered: nothing to grade, and no call (or cost).
    grades = items.map((it) => ({ verdict: "skipped", feedback: "", reference: it.reference }));
  } else {
    if (!g.settings.apiKey) return aiFail(503, "not_configured", AI_ERROR_TEXT.not_configured);
    // Only a quiz that is really sent to the model takes a use (an all-skipped one, above, is free).
    const spent = await aiSpend(g);
    if (!spent.ok) return spent.response;
    try {
      ({ grades, usage } = await callGrades({ ...g.settings, title: note.title, notes: notesForGrading(note.content_md, items), items, signal: aiSignal(request, MAX_SECONDS) }));
    } catch (e) {
      await spent.refund();
      return aiError(e);
    }
    await spent.record(usage.total);
  }

  try {
    const record: AttemptItem[] = given.map((it, i) => ({ question_id: it.question_id, question: items[i].question, answer: it.answer, verdict: grades[i].verdict, feedback: grades[i].feedback, reference: grades[i].reference }));
    await recordAttempt(note.id, "ai", record);
  } catch (e) {
    // The grading was done and paid for: still show it, and say it was not kept.
    console.error("quiz store failed", e);
    return aiReply(200, { ok: true, grades, summary: summarize(grades), usage, saved: false });
  }
  return aiReply(200, { ok: true, grades, summary: summarize(grades), usage, saved: true });
}
