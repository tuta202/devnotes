import { daysBetween } from "@/lib/review";

export type DueNote = { note_id: string; title: string; due_on: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The reminder e-mail for the notes due today, or null when nothing is due (no e-mail is sent then). */
export function buildDigest(due: DueNote[], siteUrl: string, today: string): { subject: string; html: string; text: string } | null {
  if (due.length === 0) return null;
  const base = siteUrl.replace(/\/+$/, "");
  const subject = due.length === 1 ? "1 note to read again today" : `${due.length} notes to read again today`;

  const late = (n: DueNote) => {
    const d = daysBetween(n.due_on, today);
    return d > 0 ? `${d} ${d === 1 ? "day" : "days"} overdue` : "due today";
  };

  const items = due
    .map(
      (n) =>
        `<li style="margin:0 0 10px"><a href="${esc(`${base}/admin/review/${n.note_id}`)}" style="color:#0f172a;font-weight:600;text-decoration:none">${esc(n.title)}</a>` +
        ` <span style="color:#64748b;font-size:13px">· ${late(n)}</span></li>`,
    )
    .join("");
  const html =
    `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.5;color:#0f172a;max-width:520px">` +
    `<h2 style="font-size:18px;margin:0 0 12px">${esc(subject)}</h2>` +
    `<ul style="padding-left:18px;margin:0 0 16px">${items}</ul>` +
    `<p style="margin:0 0 16px"><a href="${esc(`${base}/admin/review`)}" style="display:inline-block;background:#0f172a;color:#ffffff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Open review list</a></p>` +
    `<p style="color:#64748b;font-size:12px;margin:0">Turn this e-mail off in Account, or stop reminders for one note in its editor.</p></div>`;
  const text = `${subject}\n\n${due.map((n) => `- ${n.title} (${late(n)})\n  ${base}/admin/review/${n.note_id}`).join("\n")}\n\nOpen review list: ${base}/admin/review\n`;
  return { subject, html, text };
}

/** One row of review_digest_people: a note that is due, with the person it belongs to. */
export type PersonDue = { user_id: string; email: string; is_owner: boolean; note_id: string; title: string; due_on: string };

export type PersonDigest = { userId: string; email: string; isOwner: boolean; due: DueNote[] };

/** The rows of review_digest_people, one entry per person (in the order the rows come), each with only their own notes. */
export function groupByPerson(rows: PersonDue[]): PersonDigest[] {
  const people = new Map<string, PersonDigest>();
  for (const r of rows) {
    let p = people.get(r.user_id);
    if (!p) {
      p = { userId: r.user_id, email: r.email, isOwner: r.is_owner, due: [] };
      people.set(r.user_id, p);
    }
    p.due.push({ note_id: r.note_id, title: r.title, due_on: r.due_on });
  }
  return [...people.values()];
}

/**
 * Whether the daily e-mail may go to people other than the owner of the site: only when REVIEW_EMAIL_PEOPLE=1. Off by default, because the
 * shared Resend test sender can reach nobody but the owner's own Resend address; turn it on once a domain is verified (REVIEW_EMAIL_FROM).
 */
export const reviewEmailForPeople = () => process.env.REVIEW_EMAIL_PEOPLE === "1";

/** Who gets the e-mail: the owner always, the other people only when `includeOthers`. */
export function selectRecipients(people: PersonDigest[], includeOthers: boolean): PersonDigest[] {
  return people.filter((p) => p.isOwner || includeOthers);
}

/**
 * Where a person's e-mail goes: the address of their account. The owner of the site may have REVIEW_EMAIL_TO set (the address of the e-mail
 * service's own account, which is the only one it accepts while sending from the shared test address); then theirs goes there, as it always did.
 */
export function recipientFor(person: Pick<PersonDigest, "email" | "isOwner">, ownerOverride?: string): string {
  return person.isOwner && ownerOverride ? ownerOverride : person.email;
}
