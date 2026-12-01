import { createHash } from "node:crypto";
import { isCronAuthorized } from "@/lib/cron-auth";
import { todayLocal } from "@/lib/review";
import { buildDigest, type DueNote } from "@/lib/review-email";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Called once a day by Vercel Cron (vercel.json). Finds the notes due for re-reading and sends ONE e-mail through Resend.
 * Protected by CRON_SECRET; `?dry=1` does everything except sending. Nothing is sent when nothing is due.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!isCronAuthorized(request.headers.get("authorization"), secret)) return new Response("Unauthorized", { status: 401 });

  const dry = new URL(request.url).searchParams.has("dry");
  const today = todayLocal();

  // The due list comes through a database function that only answers to this token (the service-role key is never needed here).
  const { data, error } = await createPublicClient().rpc("review_digest", { p_token: secret, p_today: today });
  if (error) {
    console.error("review_digest failed", error.message);
    return Response.json({ ok: false, error: "Could not read the review schedule." }, { status: 500 });
  }
  const due = (data ?? []) as DueNote[];
  const digest = buildDigest(due, SITE_URL, today);
  if (!digest) return Response.json({ ok: true, due: 0, sent: false });
  if (dry) return Response.json({ ok: true, due: due.length, sent: false, dry: true, subject: digest.subject });

  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.REVIEW_EMAIL_TO;
  if (!apiKey || !to) return Response.json({ ok: false, error: "RESEND_API_KEY and REVIEW_EMAIL_TO must be set." }, { status: 500 });
  const from = process.env.REVIEW_EMAIL_FROM || `${SITE_NAME} <onboarding@resend.dev>`;

  const body = JSON.stringify({ from, to: [to], subject: digest.subject, html: digest.html, text: digest.text });
  // Same day + same content = same key, so a retry cannot send the e-mail twice; changed content gets a new key.
  const idempotencyKey = `review-digest-${today}-${createHash("sha256").update(body).digest("hex").slice(0, 16)}`;
  const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body,
  });
  if (!res.ok) {
    console.error("Resend refused the e-mail", res.status, (await res.text()).slice(0, 300));
    return Response.json({ ok: false, error: `The e-mail service answered ${res.status}.` }, { status: 502 });
  }
  return Response.json({ ok: true, due: due.length, sent: true });
}
