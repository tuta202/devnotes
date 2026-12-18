import { z } from "zod";
import { aiError, aiFail, aiGuard, aiLeftNow, aiReply, aiSignal, aiSpend } from "@/lib/ai-route";
import { MAX_INPUT_CHARS, MAX_INSTRUCTION_CHARS, MAX_PART_CHARS, addedIn, missingFrom, oversizedPart, restructureNote, splitForRestructure, wordCount } from "@/lib/restructure";

/** A note over 30,000 characters is restructured in parts side by side, so it takes about as long as one part. Keep MAX_SECONDS equal to this (aiSignal ends the call a little before). */
export const maxDuration = 120;
const MAX_SECONDS = 120;

const bodySchema = z.object({
  content_md: z.string().refine((s) => s.trim().length > 0, "empty"),
  instruction: z.string().max(MAX_INSTRUCTION_CHARS).optional(),
});

/** Also returns what the original has that the result lacks (code, links, images) and what the result added, so a silent loss or an invented fact is noticed. A long note done in parts still counts as ONE use. Nothing is saved here. */
export async function POST(request: Request) {
  const g = await aiGuard(request);
  if (!g.ok) return g.response;

  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return aiFail(400, "bad_request", "The note is empty or the request is not valid.");
  const { content_md, instruction } = parsed.data;
  if (content_md.length > MAX_INPUT_CHARS) {
    return aiFail(413, "too_long", `This note is ${content_md.length.toLocaleString("en-US")} characters; the limit is ${MAX_INPUT_CHARS.toLocaleString("en-US")}. Split it into parts and restructure each.`);
  }
  // A long note is cut at its headings and between paragraphs; one block that cannot be cut (a huge code block or a wall of text with no blank line) and is longer than a part may be is refused.
  if (oversizedPart(splitForRestructure(content_md)) !== null) {
    return aiFail(413, "too_long", `A part of this note (a code block, or text with no heading or blank line) is longer than ${MAX_PART_CHARS.toLocaleString("en-US")} characters, so it cannot be split. Add a heading or a blank line inside it, or split the note.`);
  }

  const spent = await aiSpend(g);
  if (!spent.ok) return spent.response;
  try {
    const { result, usage, parts } = await restructureNote({
      ...g.settings,
      content: content_md,
      instruction,
      signal: aiSignal(request, MAX_SECONDS),
    });
    await spent.record(usage.total);
    return aiReply(200, {
      ok: true,
      result,
      missing: missingFrom(content_md, result.content_md),
      added: addedIn(content_md, result.content_md),
      words: { before: wordCount(content_md), after: wordCount(result.content_md) },
      usage,
      parts,
      left: await aiLeftNow(g),
    });
  } catch (e) {
    await spent.fail(e);
    return aiError(e);
  }
}
