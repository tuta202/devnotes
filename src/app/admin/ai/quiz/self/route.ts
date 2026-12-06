import { z } from "zod";
import { aiFail, aiGuard, aiNote, aiReply } from "@/lib/ai-route";
import { MAX_ANSWER_CHARS, QUIZ_MAX_ITEMS, VERDICTS, summarize, type Grade } from "@/lib/quiz";
import { describeAnswer, gradeByCode, withReadPoint } from "@/lib/quiz-kinds";
import { loadBank, recordAttempt, type AttemptItem } from "@/lib/quiz-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  /** `verdict` is the person's own mark, needed for an open question; for the other kinds it is ignored (the app checks those itself). */
  items: z.array(z.object({ question_id: z.string().regex(UUID), answer: z.string().max(MAX_ANSWER_CHARS), verdict: z.enum(VERDICTS).optional() })).min(1).max(QUIZ_MAX_ITEMS),
});

/**
 * POST { note_id, items: [{ question_id, answer, verdict? }] } -> records a quiz the person marked themselves after seeing the saved
 * answers (the open questions), together with the ones the app checks by itself. Free: no AI is called. The questions come from the saved
 * bank (the browser sends ids only).
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The marks are not valid.");
  const { note_id, items } = parsed.data;

  const loaded = await aiNote(note_id);
  if (!loaded.ok) return loaded.response;
  const note = loaded.note;
  const bank = await loadBank(note.id).catch((e) => {
    console.error("quiz store failed", e);
    return null;
  });
  if (!bank) return aiFail(500, "store", "Could not read the questions. Please try again.");
  const byId = new Map(bank.map((q) => [q.id, q]));
  if (items.some((it) => !byId.has(it.question_id)) || new Set(items.map((it) => it.question_id)).size !== items.length) {
    return aiFail(409, "stale_questions", "These questions are no longer saved (new ones were written). Start a new quiz.");
  }

  let marked = false;
  const grades: Grade[] = [];
  for (const it of items) {
    const q = byId.get(it.question_id)!;
    const coded = gradeByCode(q, it.answer);
    if (coded) {
      grades.push(coded);
      continue;
    }
    if (!it.verdict) return aiFail(400, "bad_request", "Mark every open question.");
    marked = true;
    grades.push({ verdict: it.verdict, feedback: "", reference: q.reference });
  }

  try {
    const record: AttemptItem[] = items.map((it, i) => {
      const q = byId.get(it.question_id)!;
      return { question_id: it.question_id, question: q.question, answer: q.kind === "essay" ? it.answer : describeAnswer(q, it.answer), verdict: grades[i].verdict, feedback: grades[i].feedback, reference: grades[i].reference };
    });
    await recordAttempt(note.id, marked ? "self" : "auto", record);
  } catch (e) {
    console.error("quiz store failed", e);
    return aiFail(500, "store", "Could not save the result. Please try again.");
  }
  return aiReply(200, { ok: true, grades: grades.map((gr, i) => withReadPoint(gr, byId.get(items[i].question_id)!, note.content_md)), summary: summarize(grades) });
}
