import { z } from "zod";
import { aiError, aiFail, aiGuard, aiReply, aiSignal } from "@/lib/ai-route";
import { listSeriesTitles, listTags } from "@/lib/notes";
import { buildSuggestMessages, callSuggest } from "@/lib/suggest";

export const maxDuration = 60;
const MAX_SECONDS = 60; // keep equal to maxDuration (aiSignal ends the call a little before it)

const bodySchema = z.object({
  // Only the head is sent on (see SUGGEST_MAX_CHARS); the cap just keeps an absurd request from being read at all.
  content_md: z.string().max(500_000).refine((s) => s.trim().length > 0, "empty"),
  title: z.string().max(200).optional(),
  excerpt: z.string().max(500).optional(),
  tags: z.array(z.string().max(60)).max(20).optional(),
});

/**
 * POST { content_md, title?, excerpt?, tags? } -> a suggested title, summary, tags and series. Administrators only, on their
 * click; nothing is saved here. It is a small job, so it may use a lighter model (OPENAI_LIGHT_MODEL).
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { light: true });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The post is empty or the request is not valid.");
  const { content_md, title, excerpt, tags } = parsed.data;

  // Tags and series already on the blog, so the suggestion reuses them. Not essential: without them it still works.
  const [existingTags, existingSeries] = await Promise.all([
    listTags().then((t) => t.map((x) => x.tag)).catch(() => []),
    listSeriesTitles().catch(() => []),
  ]);

  try {
    const { result, usage } = await callSuggest({
      ...g.settings,
      messages: buildSuggestMessages({ content: content_md, title, excerpt, tags, existingTags, existingSeries }),
      existingSeries,
      signal: aiSignal(request, MAX_SECONDS),
    });
    return aiReply(200, { ok: true, result, usage });
  } catch (e) {
    return aiError(e);
  }
}
