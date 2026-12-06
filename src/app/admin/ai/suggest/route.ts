import { z } from "zod";
import { aiError, aiFail, aiGuard, aiReply, aiSignal, aiSpend } from "@/lib/ai-route";
import { listOwnTags, listSeriesTitles } from "@/lib/notes";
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
 * POST { content_md, title?, excerpt?, tags? } -> a suggested title, summary, tags and series. On their
 * click; nothing is saved here. It is a small job, so it may use a lighter model (OPENAI_LIGHT_MODEL).
 */
export async function POST(request: Request) {
  const g = await aiGuard(request, { light: true });
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The post is empty or the request is not valid.");
  const { content_md, title, excerpt, tags } = parsed.data;

  // Tags and series the person already uses, so the suggestion reuses them. Not essential: without them it still works.
  const [existingTags, existingSeries] = await Promise.all([
    listOwnTags().catch(() => []),
    listSeriesTitles().catch(() => []),
  ]);

  const spent = await aiSpend(g);
  if (!spent.ok) return spent.response;
  try {
    const { result, usage } = await callSuggest({
      ...g.settings,
      messages: buildSuggestMessages({ content: content_md, title, excerpt, tags, existingTags, existingSeries }),
      existingSeries,
      signal: aiSignal(request, MAX_SECONDS),
    });
    await spent.record(usage.total);
    return aiReply(200, { ok: true, result, usage });
  } catch (e) {
    await spent.refund();
    return aiError(e);
  }
}
