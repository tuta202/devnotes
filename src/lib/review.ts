/** Review reminders: how long to wait before a note should be read again. Pure logic, no database. */

/** Days to wait after each step: first reminder after 1 day, then 3, 7, 14, 30, 60 and finally every 120 days. */
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60, 120] as const;
const LAST_STEP = REVIEW_INTERVALS.length - 1;

/** How the reader judged themselves after reading the note again. */
export type ReviewGrade = "good" | "partial" | "forgot";
export const REVIEW_GRADES: ReviewGrade[] = ["good", "partial", "forgot"];
export const GRADE_LABEL: Record<ReviewGrade, string> = { good: "Remembered well", partial: "Vaguely", forgot: "Forgot" };

export const isReviewGrade = (v: unknown): v is ReviewGrade => typeof v === "string" && (REVIEW_GRADES as string[]).includes(v);

/** The step after a review: well remembered moves one step on, vague stays, forgotten goes back two steps (never below the start). */
export function nextStep(step: number, grade: ReviewGrade): number {
  const s = Math.min(Math.max(0, Math.floor(step)), LAST_STEP);
  if (grade === "good") return Math.min(s + 1, LAST_STEP);
  if (grade === "forgot") return Math.max(0, s - 2);
  return s;
}

/** "YYYY-MM-DD" plus a number of days (calendar arithmetic in UTC, so there are no daylight-saving surprises). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Today's date where the owner lives; a reminder is due from the start of that local day. */
export function todayLocal(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The new step and due date after reviewing on `today`. */
export function nextReview(step: number, grade: ReviewGrade, today: string): { step: number; dueOn: string } {
  const s = nextStep(step, grade);
  return { step: s, dueOn: addDays(today, REVIEW_INTERVALS[s]) };
}

/** Days between two "YYYY-MM-DD" dates (b − a). */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** "1 day", "3 days", "2 months" for a gap in days (used on the buttons). */
export function describeDays(days: number): string {
  if (days < 30) return days === 1 ? "1 day" : `${days} days`;
  const months = Math.round(days / 30);
  return months === 1 ? "1 month" : `${months} months`;
}
