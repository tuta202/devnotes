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
    `<p style="color:#64748b;font-size:12px;margin:0">Reminders can be turned off per post in the editor.</p></div>`;
  const text = `${subject}\n\n${due.map((n) => `- ${n.title} (${late(n)})\n  ${base}/admin/review/${n.note_id}`).join("\n")}\n\nOpen review list: ${base}/admin/review\n`;
  return { subject, html, text };
}
