import "server-only";
import { AI_ERROR_TEXT, AiError, type AiErrorCode } from "@/lib/ai";
import { requireAdmin } from "@/lib/admin-guard";
import { getNoteById } from "@/lib/notes";

/**
 * What every AI route does first and last, so the three of them (restructure, suggest, quiz) behave the same:
 * JSON only, the administrator's own session, a configured key, and one fixed sentence for each way the model can fail.
 * The model and its settings come from the environment (Vercel), so changing them never needs a code change.
 */

export const aiReply = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const aiFail = (status: number, code: string, error: string) => aiReply(status, { ok: false, code, error });

export type AiSettings = { apiKey: string; model: string; baseUrl?: string; reasoningEffort?: string };

/**
 * OPENAI_MODEL (default gpt-6-luna). `light` is for small jobs (suggestions): OPENAI_LIGHT_MODEL if set, else the same model.
 * OPENAI_REASONING_EFFORT: "low" unless set; "off" sends nothing. Restructuring and quizzing need order, not long
 * deliberation, and every reasoning token costs time and money. A model that does not accept it is asked again without.
 */
export function aiSettings(apiKey: string, { light = false }: { light?: boolean } = {}): AiSettings {
  const effort = (process.env.OPENAI_REASONING_EFFORT || "low").trim().toLowerCase();
  const main = process.env.OPENAI_MODEL || "gpt-6-luna";
  return {
    apiKey,
    model: (light && process.env.OPENAI_LIGHT_MODEL) || main,
    baseUrl: process.env.OPENAI_BASE_URL || undefined,
    reasoningEffort: effort === "off" ? undefined : effort,
  };
}

/** Is an AI key configured? (The editor and the review page show their buttons only when it is.) */
export const aiConfigured = () => Boolean(process.env.OPENAI_API_KEY);

/**
 * Checks the request is JSON from the signed-in administrator and that a key exists, and returns the parsed body.
 * A cross-site form cannot send JSON without a preflight, so the content-type check also keeps other sites from triggering a call.
 */
export async function aiGuard(request: Request, opts: { light?: boolean; /** false for routes that never call the model (they need no key) */ needsKey?: boolean } = {}) {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return { ok: false as const, response: aiFail(415, "bad_request", "Send JSON.") };
  // Owner of the site only, for now: invited people get the AI features once there is a daily limit on each person (it is the owner's key and money).
  const guard = await requireAdmin();
  if (!guard.ok) return { ok: false as const, response: aiFail(401, "forbidden", guard.error) };
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey && opts.needsKey !== false) return { ok: false as const, response: aiFail(503, "not_configured", AI_ERROR_TEXT.not_configured) };
  const body = await request.json().catch(() => null);
  return { ok: true as const, supabase: guard.supabase, settings: aiSettings(apiKey ?? "", opts), body };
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
