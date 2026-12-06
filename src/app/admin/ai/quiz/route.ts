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

/**
 * POST { note_id, question_ids? | count?, random? } -> the questions of one quiz, taken from the saved ones. No AI is called, no key is
 * needed and nothing is written: starting a quiz is free.
 *  - `question_ids`: exactly those questions (the person ticked them);
 *  - otherwise `count` of them (default 5), of the `kinds` asked for (default: all): at random when `random` is true, else the ones that most need asking first
 *    (never asked, then went badly, then partly right, then right). Questions whose passage of the note has changed since they were
 *    written are left out of these automatic choices (they are still there to tick), and each question says whether it is out of date.
 * Only the questions go back: the right answers appear after the person has answered. For a fill-in-the-blank question that is the sentence
 * and the number of blanks, for a multiple-choice one the texts of the options, never which are right.
 */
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
