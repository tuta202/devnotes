import { z } from "zod";
import { aiError, aiFail, aiGuard, aiReply, aiSignal, aiSpend } from "@/lib/ai-route";
import { MAX_INPUT_CHARS, MAX_INSTRUCTION_CHARS, buildMessages, callRestructure, missingFrom, restructureMaxTokens, wordCount } from "@/lib/restructure";

/** A long note can take a while: the model reads it, plans, and writes the whole post. (Keep MAX_SECONDS equal to it: aiSignal ends the call a little before.) */
export const maxDuration = 120;
const MAX_SECONDS = 120;

const bodySchema = z.object({
  content_md: z.string().refine((s) => s.trim().length > 0, "empty"),
  instruction: z.string().max(MAX_INSTRUCTION_CHARS).optional(),
});

/**
 * POST { content_md, instruction? } -> the text reorganised by the AI model, plus what the original has that the
 * result lacks (code, links, images) so a silent loss is noticed.
 *
 * Any signed-in person can call it while they have an AI use left today (checked in the database), only on their click, and the API key stays on the
 * server. Nothing is saved here: the editor shows the result and the person decides.
 */
export async function POST(request: Request) {
  const g = await aiGuard(request);
  if (!g.ok) return g.response;

  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The note is empty or the request is not valid.");
  const { content_md, instruction } = parsed.data;
  if (content_md.length > MAX_INPUT_CHARS) {
    return aiFail(413, "too_long", `This note is ${content_md.length.toLocaleString("en-US")} characters; the limit is ${MAX_INPUT_CHARS.toLocaleString("en-US")}. Split it into parts and restructure each.`);
  }

  const spent = await aiSpend(g);
  if (!spent.ok) return spent.response;
  try {
    const { result, usage } = await callRestructure({
      ...g.settings,
      messages: buildMessages({ content: content_md, instruction }),
      maxCompletionTokens: restructureMaxTokens(content_md.length),
      signal: aiSignal(request, MAX_SECONDS),
    });
    await spent.record(usage.total);
    return aiReply(200, {
      ok: true,
      result,
      missing: missingFrom(content_md, result.content_md),
      words: { before: wordCount(content_md), after: wordCount(result.content_md) },
      usage,
    });
  } catch (e) {
    await spent.refund();
    return aiError(e);
  }
}
