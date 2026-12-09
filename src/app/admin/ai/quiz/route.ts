import { z } from "zod";
import { aiFail, aiGuard, aiNote, aiReply } from "@/lib/ai-route";
import { QUIZ_KINDS, QUIZ_MAX_ITEMS, outdatedFlags, selectQuestions } from "@/lib/quiz";
import { publicQuestion } from "@/lib/quiz-kinds";
import { loadBank } from "@/lib/quiz-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({
  note_id: z.string().regex(UUID),
  count: z.number().int().min(1).max(QUIZ_MAX_ITEMS).optional(),
  random: z.boolean().optional(),
  /** Only questions of these kinds (when choosing by number); without it, every kind. */
  kinds: z.array(z.enum(QUIZ_KINDS)).min(1).optional(),
  question_ids: z.array(z.string().regex(UUID)).min(1).max(QUIZ_MAX_ITEMS).optional(),
});

/** Free: no AI, no key, nothing written. By default the questions that most need asking come first (never asked, then wrong, then partly right); questions whose passage changed are left out of automatic choices. The right answers are never sent here. */
export async function POST(request: Request) {
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The request is not valid.");
  const { note_id, count, random, question_ids, kinds } = parsed.data;

  const bank = await loadBank(note_id).catch((e) => {
    console.error("quiz store failed", e);
    return null;
  });
  if (!bank) return aiFail(500, "store", "Could not read the questions. Please try again.");
  if (bank.length === 0) return aiFail(409, "no_questions", "No questions are saved for this post yet. Write them first.");

  const loaded = await aiNote(note_id);
  if (!loaded.ok) return loaded.response;
  const flags = outdatedFlags(bank.map((q) => q.source), loaded.note.content_md.trim());
  const outdated = new Set(bank.filter((_, i) => flags[i] === true).map((q) => q.id));

  const picked = selectQuestions(bank, { count, random, ids: question_ids, skip: outdated, kinds });
  if (!picked) return aiFail(409, "stale_questions", "Some of those questions are no longer saved (new ones were written). Reload and choose again.");
  if (picked.length === 0) return aiFail(409, "all_outdated", "Every question was written from text that has changed since. Write new questions, or tick some to use anyway.");
  return aiReply(200, { ok: true, questions: picked.map((q) => ({ ...publicQuestion(q), outdated: outdated.has(q.id) })) });
}
