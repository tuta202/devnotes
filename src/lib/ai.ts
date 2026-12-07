import type { z } from "zod";

/**
 * The part every AI feature shares: one call to the model that must answer with JSON of a given shape, and the errors it
 * can end in. It reads no environment (the key and the model come in as arguments), so it can be tested without a network.
 * The features that use it: restructure.ts ("Restructure with AI"), suggest.ts (title, summary, tags) and quiz.ts ("Quiz me").
 */

export type Message = { role: "system" | "user"; content: string };
/** `cached` / `written`: prompt tokens read from / written to the provider's prompt cache. Present only when the API reports them (see cacheOf). */
export type Usage = { prompt: number; completion: number; total: number; cached?: number; written?: number };

/**
 * What the API says about the prompt cache for one call. Chat Completions reports `usage.prompt_tokens_details.cached_tokens`; the
 * newer models also report cache writes (the Responses API names it `cache_write_tokens`; whether Chat Completions does is exactly
 * what OPENAI_LOG_USAGE is for). Fields the API does not send stay undefined, so a provider without caching changes nothing.
 */
export function cacheOf(details: unknown): { cached?: number; written?: number } {
  if (typeof details !== "object" || details === null) return {};
  const d = details as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  return { cached: num(d.cached_tokens), written: num(d.cache_write_tokens) };
}

export type AiErrorCode = "not_configured" | "upstream" | "timeout" | "cancelled" | "refused" | "too_long_output" | "bad_output" | "rate_limited" | "auth" | "bad_model";

export class AiError extends Error {
  /** `usage`: what the model already charged for this call when it failed AFTER answering (a refusal, a cut-off or unusable answer): that money is spent either way. */
  constructor(public code: AiErrorCode, message: string, public usage?: Usage) {
    super(message);
  }
}

/** Tokens a failed call was already charged for (0 when it never got an answer). */
export const tokensSpentBy = (e: unknown) => (e instanceof AiError ? (e.usage?.total ?? 0) : 0);

/** One sentence per failure, for the person; never the API's own text (it may echo the request). */
export const AI_ERROR_TEXT: Record<AiErrorCode, string> = {
  not_configured: "AI is not set up on this server (OPENAI_API_KEY is missing).",
  upstream: "The AI service could not be reached or returned an error. Please try again.",
  timeout: "The AI took too long. Try again, or with a shorter note.",
  cancelled: "Cancelled.",
  refused: "The AI declined to process this text.",
  too_long_output: "The result did not fit in one answer. Split the note into two and try again.",
  bad_output: "The AI returned an answer that could not be used. Please try again.",
  rate_limited: "The AI service says there were too many requests or the account has no credit left. Try again later.",
  auth: "The AI service rejected the API key. Check OPENAI_API_KEY.",
  bad_model: "The AI service does not accept the configured model (or the address is wrong). Set OPENAI_MODEL / OPENAI_LIGHT_MODEL to a model your account can use, and check OPENAI_BASE_URL if you set it.",
};

/**
 * Makes sure `text` cannot close one of our own prompt blocks early (</notes>, also with spaces or another letter case inside the
 * tag): the model must keep treating everything up to the real closing tag as material, never as instructions.
 */
export const escapeTags = (text: string, ...tags: string[]) => text.replace(new RegExp(`<\\s*/\\s*(${tags.join("|")})\\s*>`, "gi"), "<\\/$1>");

export type StructuredCall<T> = {
  apiKey: string;
  model: string;
  baseUrl?: string;
  /** "minimal" | "low" | "medium" | "high"; sent only when set. A model that refuses the field gets the call again without it. */
  reasoningEffort?: string;
  /**
   * "explicit" (also when not set): ask OpenAI not to write this prompt to its prompt cache. On GPT-5.6+ every cache write is billed at 1.25x the
   * input price, and this app never sends the same prompt twice (a different note, part or schema each time), so a write is never read back.
   * "auto": leave the provider's own default (writes on). A model or endpoint that refuses the field gets the call again without it.
   */
  promptCache?: "explicit" | "auto";
  messages: Message[];
  /** Name of the answer's shape, and the same shape as a strict JSON Schema (every field required, nothing extra). */
  schemaName: string;
  jsonSchema: object;
  /** Checks what came back; anything that does not fit is a "bad_output". */
  schema: z.ZodType<T>;
  maxCompletionTokens?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
};

/** Ask the model for JSON of a given shape (OpenAI Chat Completions with a strict JSON schema). Throws AiError. */
export async function callStructured<T>(o: StructuredCall<T>): Promise<{ data: T; usage: Usage }> {
  const doFetch = o.fetchImpl ?? fetch;
  const body: Record<string, unknown> = {
    model: o.model,
    messages: o.messages,
    max_completion_tokens: o.maxCompletionTokens ?? 20_000,
    response_format: { type: "json_schema", json_schema: { name: o.schemaName, strict: true, schema: o.jsonSchema } },
  };
  if (o.reasoningEffort) body.reasoning_effort = o.reasoningEffort;
  // "explicit" mode with no breakpoint placed = nothing is written to the cache (and nothing is read from it).
  if (o.promptCache !== "auto") body.prompt_cache_options = { mode: "explicit" };

  const send = async () => {
    try {
      return await doFetch(`${(o.baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${o.apiKey}` },
        body: JSON.stringify(body),
        signal: o.signal,
      });
    } catch (e) {
      if (e instanceof Error && e.name === "TimeoutError") throw new AiError("timeout", "timeout");
      if (e instanceof Error && e.name === "AbortError") throw new AiError("cancelled", "cancelled");
      throw new AiError("upstream", "network error");
    }
  };

  let res = await send();
  // A model or endpoint that does not know an optional field (the reasoning setting, the cache option) refuses it with a 400 that names it:
  // ask again without that field, one at a time, rather than fail every time. Any other 400 is a real error.
  for (let attempt = 0; attempt < 2 && res.status === 400; attempt++) {
    const detail = await res.clone().text().catch(() => "");
    if (body.prompt_cache_options !== undefined && /prompt_cache/i.test(detail)) delete body.prompt_cache_options;
    else if (body.reasoning_effort !== undefined && /reasoning/i.test(detail)) delete body.reasoning_effort;
    else break;
    res = await send();
  }

  if (!res.ok) {
    // The body is for the server log only; it can contain part of the request.
    const detail = await res.text().catch(() => "");
    console.error(`ai (${o.schemaName}): API answered`, res.status, detail.slice(0, 500));
    // A wrong model name is a configuration mistake, not a network failure: say so (before the generic 4xx answers below).
    if (res.status === 404 || /model_not_found|does not have access to model|model[^.\n]{0,80}(does not exist|is not supported|not supported)|invalid model/i.test(detail)) throw new AiError("bad_model", "model");
    if (res.status === 401 || res.status === 403) throw new AiError("auth", "auth");
    if (res.status === 429) throw new AiError("rate_limited", "rate limited");
    throw new AiError("upstream", `status ${res.status}`);
  }

  let json: { choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number; prompt_tokens_details?: unknown; completion_tokens_details?: unknown } };
  try {
    json = await res.json();
  } catch {
    throw new AiError("bad_output", "not json");
  }
  const u = json.usage;
  const cache = cacheOf(u?.prompt_tokens_details);
  const usage: Usage = { prompt: u?.prompt_tokens ?? 0, completion: u?.completion_tokens ?? 0, total: u?.total_tokens ?? 0, ...(cache.cached !== undefined && { cached: cache.cached }), ...(cache.written !== undefined && { written: cache.written }) };
  // Opt-in (server log only, never the text): the raw token details, to see whether the model caches and bills cache writes.
  if (process.env.OPENAI_LOG_USAGE === "1") console.info(`ai usage (${o.schemaName}, ${o.model}):`, JSON.stringify({ prompt: usage.prompt, completion: usage.completion, prompt_details: u?.prompt_tokens_details ?? null, completion_details: u?.completion_tokens_details ?? null }));
  const choice = json.choices?.[0];
  if (choice?.message?.refusal) throw new AiError("refused", "refused", usage);
  if (choice?.finish_reason === "length") throw new AiError("too_long_output", "length", usage);
  const content = choice?.message?.content;
  if (!content) throw new AiError("bad_output", "empty", usage);

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new AiError("bad_output", "answer is not json", usage);
  }
  const ok = o.schema.safeParse(parsed);
  if (!ok.success) throw new AiError("bad_output", "answer has the wrong shape", usage);

  return { data: ok.data, usage };
}
