import { z } from "zod";
import { aiFail, aiGuard, aiNote, aiReply } from "@/lib/ai-route";
import { MAX_ANSWER_CHARS, QUIZ_MAX_ITEMS, type Grade } from "@/lib/quiz";
import { gradeByCode, withReadPoint } from "@/lib/quiz-kinds";
import { loadBank } from "@/lib/quiz-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  /** What was answered ("answer" is a JSON list for the kinds that are not open questions). `question_ids` alone still works. */
  items: z.array(z.object({ question_id: z.string().regex(UUID), answer: z.string().max(MAX_ANSWER_CHARS) })).min(1).max(QUIZ_MAX_ITEMS).optional(),
  question_ids: z.array(z.string().regex(UUID)).min(1).max(QUIZ_MAX_ITEMS).optional(),
});

/**
 * POST { note_id, items | question_ids } -> the saved right answers of those questions ("Show answers"), and, for the questions the app
 * checks by itself (fill-in-the-blank, multiple choice), how each answer went. No AI is called and no tokens are used: for the open
 * questions the person compares with their own answers and marks themselves (see ../self).
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success || (!parsed.data.items && !parsed.data.question_ids)) return aiFail(400, "bad_request", "The request is not valid.");
  const given = parsed.data.items ?? parsed.data.question_ids!.map((id) => ({ question_id: id, answer: "" }));

  const loaded = await aiNote(parsed.data.note_id);
  if (!loaded.ok) return loaded.response;
  const bank = await loadBank(loaded.note.id).catch((e) => {
    console.error("quiz store failed", e);
    return null;
  });
  if (!bank) return aiFail(500, "store", "Could not read the questions. Please try again.");
  const byId = new Map(bank.map((q) => [q.id, q]));
  if (given.some((it) => !byId.has(it.question_id))) return aiFail(409, "stale_questions", "These questions are no longer saved (new ones were written). Start a new quiz.");

  const grades: (Grade | null)[] = given.map((it) => {
    const q = byId.get(it.question_id)!;
    const grade = gradeByCode(q, it.answer);
    return grade ? withReadPoint(grade, q, loaded.note.content_md) : null;
  });
  return aiReply(200, { ok: true, references: given.map((it) => byId.get(it.question_id)!.reference), grades });
}
