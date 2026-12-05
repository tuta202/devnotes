import { z } from "zod";
import { aiFail, aiGuard, aiReply } from "@/lib/ai-route";
import { QUIZ_MAX_ITEMS } from "@/lib/quiz";
import { loadBank } from "@/lib/quiz-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({ note_id: z.string().regex(UUID), question_ids: z.array(z.string().regex(UUID)).min(1).max(QUIZ_MAX_ITEMS) });

/**
 * POST { note_id, question_ids } -> the saved right answers of those questions ("Show answers"). No AI is called and no tokens
 * are used: the person compares with their own answers and marks themselves (see ../self).
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The request is not valid.");
  const bank = await loadBank(parsed.data.note_id).catch((e) => {
    console.error("quiz store failed", e);
    return null;
  });
  if (!bank) return aiFail(500, "store", "Could not read the questions. Please try again.");
  const byId = new Map(bank.map((q) => [q.id, q.reference]));
  if (parsed.data.question_ids.some((id) => !byId.has(id))) return aiFail(409, "stale_questions", "These questions are no longer saved (new ones were written). Start a new quiz.");
  return aiReply(200, { ok: true, references: parsed.data.question_ids.map((id) => byId.get(id) ?? "") });
}
