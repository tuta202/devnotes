import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { listTags } from "@/lib/notes";
import { AI_ERROR_TEXT, AiError, MAX_INPUT_CHARS, MAX_INSTRUCTION_CHARS, buildMessages, callRestructure, missingFrom, wordCount } from "@/lib/restructure";

/** A long note can take a while: the model reads it, plans, and writes the whole post. */
export const maxDuration = 120;
const CALL_TIMEOUT_MS = 100_000;

const bodySchema = z.object({
  content_md: z.string().refine((s) => s.trim().length > 0, "empty"),
  title: z.string().max(200).optional(),
  instruction: z.string().max(MAX_INSTRUCTION_CHARS).optional(),
});

/** "low" unless OPENAI_REASONING_EFFORT says otherwise; "off" sends nothing. Restructuring needs order, not long deliberation, and every reasoning token costs time and money. */
function reasoningEffort(): string | undefined {
  const v = (process.env.OPENAI_REASONING_EFFORT || "low").trim().toLowerCase();
  return v === "off" ? undefined : v;
}

const reply = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status: number, code: string, error: string) => reply(status, { ok: false, code, error });

/**
 * POST { content_md, title?, instruction? } -> the note reorganised by the AI model, plus what the original has that the
 * result lacks (code, links, images) so a silent loss is noticed.
 *
 * Only an administrator can call it (checked with their own session), only on their click, and the API key stays on the
 * server. Nothing is saved here: the editor shows the result and the person decides.
 */
export async function POST(request: Request) {
  // A cross-site form cannot send JSON without a preflight, so this also keeps other sites from triggering a call.
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return fail(415, "bad_request", "Send JSON.");

  const guard = await requireAdmin();
  if (!guard.ok) return fail(401, "forbidden", guard.error);

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return fail(503, "not_configured", AI_ERROR_TEXT.not_configured);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "bad_request", "The note is empty or the request is not valid.");
  const { content_md, title, instruction } = parsed.data;
  if (content_md.length > MAX_INPUT_CHARS) {
    return fail(413, "too_long", `This note is ${content_md.length.toLocaleString("en-US")} characters; the limit is ${MAX_INPUT_CHARS.toLocaleString("en-US")}. Split it into parts and restructure each.`);
  }

  // The tags already used on the blog, so the model reuses them instead of inventing near-duplicates. Not essential.
  const existingTags = await listTags().then((t) => t.map((x) => x.tag)).catch(() => []);

  try {
    const { result, usage } = await callRestructure({
      apiKey,
      model: process.env.OPENAI_MODEL || "gpt-6-luna",
      baseUrl: process.env.OPENAI_BASE_URL || undefined,
      reasoningEffort: reasoningEffort(),
      messages: buildMessages({ title, content: content_md, existingTags, instruction }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(CALL_TIMEOUT_MS)]),
    });
    return reply(200, {
      ok: true,
      result,
      missing: missingFrom(content_md, result.content_md),
      words: { before: wordCount(content_md), after: wordCount(result.content_md) },
      usage,
    });
  } catch (e) {
    const code = e instanceof AiError ? e.code : "upstream";
    if (!(e instanceof AiError)) console.error("restructure failed", e);
    const status = code === "auth" || code === "not_configured" ? 503 : code === "rate_limited" ? 429 : code === "timeout" ? 504 : code === "cancelled" ? 499 : 502;
    return fail(status, code, AI_ERROR_TEXT[code]);
  }
}
