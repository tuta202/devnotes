import { z } from "zod";
import { aiFail, aiGuard, aiNote, aiReply } from "@/lib/ai-route";
import { quizOverview } from "@/lib/quiz-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bodySchema = z.object({ note_id: z.string().regex(UUID) });

/**
 * POST { note_id } -> what the quiz panel shows when it opens: the saved questions (with how many times each was asked and how
 * it went, never the right answers), whether the post was edited since they were written, the last result, and what writing
 * them would take. Reads the database only: no AI is called and no key is needed.
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { needsKey: false });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The request is not valid.");

  const loaded = await aiNote(parsed.data.note_id);
  if (!loaded.ok) return loaded.response;
  try {
    return aiReply(200, { ok: true, overview: await quizOverview(loaded.note.id, loaded.note.content_md) });
  } catch (e) {
    console.error("quiz store failed", e);
    return aiFail(500, "store", "Could not read the questions. Please try again.");
  }
}
