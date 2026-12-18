import "server-only";
import { AI_ERROR_TEXT, AiError, tokensSpentBy, type AiErrorCode } from "@/lib/ai";
import { requireUser } from "@/lib/admin-guard";
import { createClient } from "@/lib/supabase/server";
import { getNoteById } from "@/lib/notes";

/** Shared start and end of the AI routes: JSON only, the person's own session, a configured key, and a fixed sentence for each failure. A use that calls the model is counted in the database (aiSpend). */

export const aiReply = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const aiFail = (status: number, code: string, error: string) => aiReply(status, { ok: false, code, error });

export type AiSettings = { apiKey: string; model: string; baseUrl?: string; reasoningEffort?: string; promptCache: "explicit" | "auto" };

/**
 * OPENAI_MODEL (default gpt-6-luna). `light` is for small jobs (suggestions): OPENAI_LIGHT_MODEL if set, else the same model.
 * OPENAI_REASONING_EFFORT: "low" unless set; "off" sends nothing. Restructuring and quizzing need order, not long
 * deliberation, and every reasoning token costs time and money. A model that does not accept it is asked again without.
 * OPENAI_PROMPT_CACHE: unset = "explicit" (the call does not write the prompt to OpenAI's cache, which is billed and never read back here); "auto" = the provider's default.
 */
export function aiSettings(apiKey: string, { light = false }: { light?: boolean } = {}): AiSettings {
  const effort = (process.env.OPENAI_REASONING_EFFORT || "low").trim().toLowerCase();
  const main = process.env.OPENAI_MODEL || "gpt-6-luna";
  return {
    apiKey,
    model: (light && process.env.OPENAI_LIGHT_MODEL) || main,
    baseUrl: process.env.OPENAI_BASE_URL || undefined,
    reasoningEffort: effort === "off" ? undefined : effort,
    // OPENAI_PROMPT_CACHE=auto brings back the provider's own caching (GPT-5.6+ bills each cache write at 1.25x; this app never reads one back).
    promptCache: (process.env.OPENAI_PROMPT_CACHE || "").trim().toLowerCase() === "auto" ? "auto" : "explicit",
  };
}

export const aiConfigured = () => Boolean(process.env.OPENAI_API_KEY);

export type AiAccess = { enabled: boolean; reason: string | null; left: number | null; /** the daily allowance; null for the owner (no limit) and when it could not be read */ limit: number | null };

/**
 * The AI buttons are offered when a key is configured AND the person has an allowance (the owner of the site always does). `left` is the uses
 * remaining today, or null for the owner (no limit). Read from the database: the same numbers aiSpend enforces.
 */
export async function aiAccess(): Promise<AiAccess> {
  if (!aiConfigured()) return { enabled: false, reason: "AI is not set up on this server (OPENAI_API_KEY)", left: null, limit: null };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("my_account");
    if (error || !data) return { enabled: false, reason: "Could not check your AI allowance", left: null, limit: null };
    const a = data as { ai_limit: number | null; ai_used: number };
    if (a.ai_limit === null) return { enabled: true, reason: null, left: null, limit: null };
    if (a.ai_limit === 0) return { enabled: false, reason: "AI is not turned on for your account. Ask the owner of the site.", left: 0, limit: 0 };
    const left = Math.max(0, a.ai_limit - a.ai_used);
    return { enabled: true, reason: null, left, limit: a.ai_limit };
  } catch {
    return { enabled: false, reason: "Could not check your AI allowance", left: null, limit: null };
  }
}

/**
 * The uses left today, read after a route has taken, kept or given back its uses, so the page can show the number that is true now.
 * Undefined when it cannot be read (the page then keeps what it had); null for the owner (no limit).
 */
export async function aiLeftNow(g: AiGuarded): Promise<number | null | undefined> {
  try {
    const { data, error } = await g.supabase.rpc("my_account");
    if (error || !data) return undefined;
    const a = data as { ai_limit: number | null; ai_used: number };
    return a.ai_limit === null ? null : Math.max(0, a.ai_limit - a.ai_used);
  } catch {
    return undefined;
  }
}

/**
 * Checks the request is JSON from a signed-in person and that a key exists, and returns the parsed body. It does not take a use: a route
 * calls aiSpend right before the model, once its input has been checked.
 * A cross-site form cannot send JSON without a preflight, so the content-type check also keeps other sites from triggering a call.
 */
export async function aiGuard(request: Request, opts: { light?: boolean; /** false for routes that never call the model (they need no key) */ needsKey?: boolean } = {}) {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return { ok: false as const, response: aiFail(415, "bad_request", "Send JSON.") };
  const guard = await requireUser();
  if (!guard.ok) return { ok: false as const, response: aiFail(401, "forbidden", guard.error) };
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey && opts.needsKey !== false) return { ok: false as const, response: aiFail(503, "not_configured", AI_ERROR_TEXT.not_configured) };
  const body = await request.json().catch(() => null);
  return { ok: true as const, supabase: guard.supabase, settings: aiSettings(apiKey ?? "", opts), body };
}

type AiGuarded = { supabase: Awaited<ReturnType<typeof requireUser>> extends infer R ? (R extends { supabase: infer S } ? S : never) : never };

/**
 * Takes one use from the person's daily allowance, right before a call to the model. The count is kept by the database in one atomic step, so
 * two clicks at once cannot both take the last use. On `ok: true`, call `record(tokens)` when the call worked, or `refund()` when it failed
 * (a failed call must not cost the person a use). On a failure prefer `fail(error)`: it gives the use back and still counts the tokens of an answer that could not be used. When there is no use left the answer is 429 with a sentence that says so.
 */
export async function aiSpend(g: AiGuarded) {
  const { data, error } = await g.supabase.rpc("ai_spend");
  if (error || !data) {
    console.error("ai_spend failed", error?.message);
    return { ok: false as const, response: aiFail(500, "store", "Could not check your AI allowance. Please try again.") };
  }
  const r = data as { allowed: boolean; limit: number | null; used: number };
  if (!r.allowed) {
    const text = !r.limit ? "AI is not turned on for your account. Ask the owner of the site." : `You have used your ${r.limit} AI ${r.limit === 1 ? "use" : "uses"} for today. They come back at midnight (Vietnam time).`;
    return { ok: false as const, response: aiReply(429, { ok: false, code: "limit", error: text, ...(r.limit ? { left: 0 } : {}) }) };
  }
  const record = async (tokens: number) => {
    await g.supabase.rpc("ai_add_tokens", { p_tokens: Math.round(tokens) });
  };
  const refund = async () => {
    await g.supabase.rpc("ai_refund");
  };
  return {
    ok: true as const,
    refund,
    record,
    /** The call failed: its tokens are counted when the model had already answered (refusal, cut-off, unusable answer), and the use is given back. */
    fail: async (e: unknown) => {
      const tokens = tokensSpentBy(e);
      if (tokens > 0) await record(tokens);
      await refund();
    },
  };
}

/** The answer for a failed model call: a fixed sentence, never the API's own text. */
export function aiError(e: unknown) {
  const code: AiErrorCode = e instanceof AiError ? e.code : "upstream";
  if (!(e instanceof AiError)) console.error("ai call failed", e);
  const status = code === "auth" || code === "not_configured" || code === "bad_model" ? 503 : code === "rate_limited" ? 429 : code === "timeout" ? 504 : code === "cancelled" ? 499 : 502;
  return aiFail(status, code, AI_ERROR_TEXT[code]);
}

/**
 * Time kept back from the route's `maxDuration` for what comes after the model answers (saving, sending the reply). The model
 * call must give up BEFORE the platform kills the route, otherwise the person gets a bare platform error instead of our sentence.
 */
export const AI_TIMEOUT_MARGIN_S = 10;

/**
 * The signal for one model call: the browser going away, or the time left in the route. Pass the route's own `maxDuration` (a route
 * cannot import it: Next reads that export statically), so the two numbers are written next to each other and cannot drift apart.
 */
export const aiSignal = (request: Request, maxDurationSeconds: number) =>
  AbortSignal.any([request.signal, AbortSignal.timeout(Math.max(1, maxDurationSeconds - AI_TIMEOUT_MARGIN_S) * 1000)]);

/**
 * The note a route works on, from the administrator's own session. A note that does not exist is a 404; a database that failed is a
 * 500 (not a "not found" that would send the person looking for a post that is there).
 */
export async function aiNote(id: string) {
  try {
    const note = await getNoteById(id);
    if (!note) return { ok: false as const, response: aiFail(404, "not_found", "That post was not found.") };
    return { ok: true as const, note };
  } catch (e) {
    console.error("ai: could not load the note", e);
    return { ok: false as const, response: aiFail(500, "store", "Could not read the post. Please try again.") };
  }
}
