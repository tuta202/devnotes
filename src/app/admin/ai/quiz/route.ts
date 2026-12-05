import { z } from "zod";
import { aiError, aiFail, aiGuard, aiReply, aiSignal } from "@/lib/ai-route";
import { getNoteById } from "@/lib/notes";
import { QUIZ_COUNTS, QUIZ_MAX_CHARS, QUIZ_MIN_CHARS, bankSize, buildQuestionMessages, callQuestions, isStale, pickQuestions } from "@/lib/quiz";
import { contentHash, loadBank, replaceBank } from "@/lib/quiz-store";
import { wordCount } from "@/lib/restructure";

export const maxDuration = 90;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({ note_id: z.string().regex(UUID), count: z.number().int().optional(), regenerate: z.boolean().optional() });

const storeError = (e: unknown) => {
  console.error("quiz store failed", e);
  return aiFail(500, "store", "Could not read or save the questions. Please try again.");
};

/**
 * POST { note_id, count?, regenerate? } -> `count` questions for that note, picked from its saved bank.
 *
 * The bank is written by the AI once (about one question per 120 words, with the right answer from the note) and kept; later
 * quizzes pick from it without calling the model. It is written again only when there is none yet or `regenerate` is true.
 * The note is read from the database with the administrator's own session (the text is never taken from the request), and only
 * the questions go back: the right answers appear after the person has answered.
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The request is not valid.");
  const count = (QUIZ_COUNTS as readonly number[]).includes(parsed.data.count ?? 5) ? (parsed.data.count ?? 5) : 5;

  const note = await getNoteById(parsed.data.note_id).catch(() => null);
  if (!note) return aiFail(404, "not_found", "That post was not found.");
  const text = note.content_md.trim();
  if (text.length < QUIZ_MIN_CHARS) return aiFail(422, "too_short", "This post is too short to ask questions about. Write a little more first.");
  if (text.length > QUIZ_MAX_CHARS) return aiFail(413, "too_long", `This post is ${text.length.toLocaleString("en-US")} characters; the limit for a quiz is ${QUIZ_MAX_CHARS.toLocaleString("en-US")}.`);

  const hash = contentHash(text);
  let usage = { prompt: 0, completion: 0, total: 0 };
  let generated = false;
  let bank;
  try {
    bank = await loadBank(note.id);
    if (parsed.data.regenerate || bank.length === 0) {
      if (!g.settings.apiKey) return aiFail(503, "not_configured", "AI is not set up on this server (OPENAI_API_KEY is missing).");
      const want = bankSize(wordCount(text));
      const made = await callQuestions({ ...g.settings, messages: buildQuestionMessages({ title: note.title, content: text, count: want }), count: want, signal: aiSignal(request) });
      if (made.questions.length === 0) return aiFail(502, "bad_output", "The AI did not produce any questions. Please try again.");
      await replaceBank(note.id, hash, made.questions);
      bank = await loadBank(note.id);
      usage = made.usage;
      generated = true;
    }
  } catch (e) {
    return e instanceof Error && e.message.startsWith("quiz store") ? storeError(e) : aiError(e);
  }

  const picked = pickQuestions(bank, count);
  return aiReply(200, {
    ok: true,
    questions: picked.map((q) => ({ id: q.id, question: q.question, topic: q.topic })),
    bank: { size: bank.length, stale: !generated && isStale(bank[0]?.content_hash, hash), generated, createdAt: bank[0]?.created_at ?? null },
    usage,
  });
}
