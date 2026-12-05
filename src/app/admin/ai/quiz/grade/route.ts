import { z } from "zod";
import { aiError, aiFail, aiGuard, aiReply, aiSignal } from "@/lib/ai-route";
import { getNoteById } from "@/lib/notes";
import { MAX_ANSWER_CHARS, QUIZ_MAX_CHARS, buildGradeMessages, callGrades, summarize, type Grade, type Item } from "@/lib/quiz";
import { loadBank, recordAttempt, type AttemptItem } from "@/lib/quiz-store";

export const maxDuration = 90;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  items: z.array(z.object({ question_id: z.string().regex(UUID), answer: z.string().max(MAX_ANSWER_CHARS) })).min(1).max(8),
});

/**
 * POST { note_id, items: [{ question_id, answer }] } -> a grade and feedback for each answer, plus the right answers, a score
 * and which reminder answer it looks like; the quiz is recorded. The questions and their expected answers are read from the
 * saved bank (the browser sends only ids), and the note again from the database: they are the only source of truth for the grading.
 */
export async function POST(request: Request) {
  const g = await aiGuard(request);
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The answers are not valid.");
  const { note_id, items: given } = parsed.data;

  const note = await getNoteById(note_id).catch(() => null);
  if (!note) return aiFail(404, "not_found", "That post was not found.");
  const text = note.content_md.trim();
  if (text.length > QUIZ_MAX_CHARS) return aiFail(413, "too_long", "This post is too long for a quiz.");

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
  const items: Item[] = given.map((it) => ({ question: byId.get(it.question_id)!.question, reference: byId.get(it.question_id)!.reference, answer: it.answer }));

  let grades: Grade[];
  let usage = { prompt: 0, completion: 0, total: 0 };
  if (items.every((it) => it.answer.trim() === "")) {
    // Nothing answered: nothing to grade, and no call (or cost).
    grades = items.map((it) => ({ verdict: "skipped", feedback: "", reference: it.reference }));
  } else {
    try {
      ({ grades, usage } = await callGrades({ ...g.settings, messages: buildGradeMessages({ title: note.title, content: text, items }), items, signal: aiSignal(request) }));
    } catch (e) {
      return aiError(e);
    }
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
