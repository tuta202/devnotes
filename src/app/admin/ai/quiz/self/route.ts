import { z } from "zod";
import { aiFail, aiGuard, aiReply } from "@/lib/ai-route";
import { MAX_ANSWER_CHARS, QUIZ_MAX_ITEMS, VERDICTS, summarize, type Grade } from "@/lib/quiz";
import { loadBank, recordAttempt, type AttemptItem } from "@/lib/quiz-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  items: z.array(z.object({ question_id: z.string().regex(UUID), answer: z.string().max(MAX_ANSWER_CHARS), verdict: z.enum(VERDICTS) })).min(1).max(QUIZ_MAX_ITEMS),
});

/**
 * POST { note_id, items: [{ question_id, answer, verdict }] } -> records a quiz the person marked themselves after seeing the
 * saved answers. Free: no AI is called. The questions come from the saved bank (the browser sends ids only).
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The marks are not valid.");
  const { note_id, items } = parsed.data;

  const bank = await loadBank(note_id).catch((e) => {
    console.error("quiz store failed", e);
    return null;
  });
  if (!bank) return aiFail(500, "store", "Could not read the questions. Please try again.");
  const byId = new Map(bank.map((q) => [q.id, q]));
  if (items.some((it) => !byId.has(it.question_id)) || new Set(items.map((it) => it.question_id)).size !== items.length) {
    return aiFail(409, "stale_questions", "These questions are no longer saved (new ones were written). Start a new quiz.");
  }

  const grades: Grade[] = items.map((it) => ({ verdict: it.verdict, feedback: "", reference: byId.get(it.question_id)!.reference }));
  try {
    const record: AttemptItem[] = items.map((it, i) => ({ question_id: it.question_id, question: byId.get(it.question_id)!.question, answer: it.answer, verdict: it.verdict, feedback: "", reference: grades[i].reference }));
    await recordAttempt(note_id, "self", record);
  } catch (e) {
    console.error("quiz store failed", e);
    return aiFail(500, "store", "Could not save the result. Please try again.");
  }
  return aiReply(200, { ok: true, grades, summary: summarize(grades) });
}
