import { createHash } from "node:crypto";
import { isCronAuthorized } from "@/lib/cron-auth";
import { todayLocal } from "@/lib/review";
import { buildDigest, groupByPerson, recipientFor, reviewEmailForPeople, selectRecipients, type PersonDue } from "@/lib/review-email";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Called once a day by Vercel Cron (vercel.json). Finds the notes due for re-reading and sends ONE e-mail to the owner of the site (and, only when REVIEW_EMAIL_PEOPLE=1, to each
 * other person who asked for it), each listing only that person's own notes, through Resend. Protected by CRON_SECRET; `?dry=1` does everything
 * except sending. Nobody gets an e-mail when nothing of theirs is due; one person's failure does not stop the others.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!isCronAuthorized(request.headers.get("authorization"), secret)) return new Response("Unauthorized", { status: 401 });

  const dry = new URL(request.url).searchParams.has("dry");
  const today = todayLocal();

  // The due list comes through a database function that only answers to this token (the service-role key is never needed here).
  const { data, error } = await createPublicClient().rpc("review_digest_people", { p_token: secret, p_today: today });
  if (error) {
    console.error("review_digest_people failed", error.message);
    return Response.json({ ok: false, error: "Could not read the review schedule." }, { status: 500 });
  }
  // The owner of the site always; the other people only when REVIEW_EMAIL_PEOPLE=1 (see reviewEmailForPeople).
  const people = selectRecipients(groupByPerson((data ?? []) as PersonDue[]), reviewEmailForPeople());
  if (people.length === 0) return Response.json({ ok: true, people: 0, sent: 0, failed: 0 });
  if (dry) return Response.json({ ok: true, people: people.length, due: people.map((p) => p.due.length), sent: 0, failed: 0, dry: true });

  const apiKey = process.env.RESEND_API_KEY;
  const ownerTo = process.env.REVIEW_EMAIL_TO || undefined;
  if (!apiKey) return Response.json({ ok: false, error: "RESEND_API_KEY must be set." }, { status: 500 });
  const from = process.env.REVIEW_EMAIL_FROM || `${SITE_NAME} <onboarding@resend.dev>`;

  let sent = 0;
  let failed = 0;
  for (const [i, person] of people.entries()) {
    const digest = buildDigest(person.due, SITE_URL, today);
    if (!digest) continue;
    const body = JSON.stringify({ from, to: [recipientFor(person, ownerTo)], subject: digest.subject, html: digest.html, text: digest.text });
    // Same day + same person + same content = same key, so a retry cannot send the e-mail twice; changed content gets a new key.
    const idempotencyKey = `review-digest-${today}-${person.userId}-${createHash("sha256").update(body).digest("hex").slice(0, 16)}`;
    try {
      const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body,
      });
      if (res.ok) sent++;
      else {
        failed++;
        // Never the address or the title in the log: the status is enough to act on (the shared test sender only reaches the Resend account's own address).
        console.error("Resend refused an e-mail", res.status);
      }
    } catch {
      failed++;
      console.error("Resend could not be reached");
    }
    if (i < people.length - 1) await new Promise((r) => setTimeout(r, 600)); // the service allows a couple of requests a second
  }
  return Response.json({ ok: failed === 0, people: people.length, sent, failed }, { status: failed === 0 ? 200 : 502 });
}
