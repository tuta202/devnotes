import { z } from "zod";
import { aiError, aiFail, aiGuard, aiNote, aiReply, aiSignal } from "@/lib/ai-route";
import { QUIZ_MAX_CHARS, QUIZ_MIN_CHARS, allocateQuestions, callQuestionGroups, splitIntoGroups, worthReplacing } from "@/lib/quiz";
import { contentHash, loadBank, quizOverview, replaceBank } from "@/lib/quiz-store";
import { wordCount } from "@/lib/restructure";

export const maxDuration = 90;
const MAX_SECONDS = 90; // keep equal to maxDuration (aiSignal ends the call a little before it)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({ note_id: z.string().regex(UUID), replace: z.boolean().optional() });

/**
 * Notes whose questions are being written right now by THIS server instance. A second click (or a second tab) while the first
 * is still waiting for the model would pay for the same questions twice; it is told to wait instead. It is a guard per instance,
 * not a lock across them, which is enough here: there is one administrator, and the questions are replaced all at once anyway.
 */
const writing = new Set<string>();

/**
 * POST { note_id, replace? } -> the AI writes the questions of that note and they are saved (the only place a quiz calls the model to
 * write). It never replaces what is saved by accident: when questions already exist, `replace: true` must be sent, which is what
 * the panel's confirmation sends. About one question per 120 words; a long note is written in several calls, one per group of "##"
 * sections, so every part gets questions. A new set that is much smaller than what is saved is refused (the saved questions, with
 * their history, stay). The note is read from the database with the administrator's own session, never taken from the request.
 */
export async function POST(request: Request) {
  const g = await aiGuard(request);
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The request is not valid.");

  const loaded = await aiNote(parsed.data.note_id);
  if (!loaded.ok) return loaded.response;
  const note = loaded.note;
  const text = note.content_md.trim();
  if (text.length < QUIZ_MIN_CHARS) return aiFail(422, "too_short", "This post is too short to ask questions about. Write a little more first.");
  if (text.length > QUIZ_MAX_CHARS) return aiFail(413, "too_long", `This post is ${text.length.toLocaleString("en-US")} characters; the limit for a quiz is ${QUIZ_MAX_CHARS.toLocaleString("en-US")}.`);

  if (writing.has(note.id)) return aiFail(409, "busy", "The questions for this post are already being written. Wait a moment, then try again.");
  writing.add(note.id);
  try {
    const saved = await loadBank(note.id);
    if (saved.length > 0 && !parsed.data.replace) {
      return aiFail(409, "exists", "This post already has saved questions. Writing new ones replaces them: confirm that first.");
    }
    // A short note is one call; a long one is cut at its "##" headings and every group gets its share of the questions.
    const groups = splitIntoGroups(text);
    const counts = allocateQuestions(groups.map(wordCount));
    const want = counts.reduce((n, c) => n + c, 0);
    const made = await callQuestionGroups({ ...g.settings, title: note.title, groups, counts, signal: aiSignal(request, MAX_SECONDS) });
    if (made.questions.length === 0) return aiFail(502, "bad_output", "The AI did not produce any questions. Please try again.");
    if (!worthReplacing(made.questions.length, want, saved.length)) {
      return aiFail(502, "bad_output", `The AI wrote only ${made.questions.length} questions, fewer than the ${saved.length} saved ones, so the saved questions were kept. Please try again.`);
    }
    await replaceBank(note.id, contentHash(text), made.questions);
    return aiReply(200, { ok: true, wrote: made.questions.length, overview: await quizOverview(note.id, note.content_md), usage: made.usage });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("quiz store")) {
      console.error("quiz store failed", e);
      return aiFail(500, "store", "Could not read or save the questions. Please try again.");
    }
    return aiError(e);
  } finally {
    writing.delete(note.id);
  }
}
