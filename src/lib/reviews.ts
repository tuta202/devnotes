import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { NoteStatus } from "@/lib/note-schema";

export type ReviewRow = {
  note_id: string;
  step: number;
  due_on: string;
  last_reviewed_on: string | null;
  review_count: number;
  notes: { id: string; slug: string; title: string; tags: string[]; status: NoteStatus } | null;
};

const COLUMNS = "note_id,step,due_on,last_reviewed_on,review_count,notes(id,slug,title,tags,status)";

/** How many notes are due today or earlier (shown as a badge in the admin menu). Zero when the table cannot be read. */
export async function countDueReviews(today: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase.from("note_reviews").select("note_id", { count: "exact", head: true }).lte("due_on", today);
  return error ? 0 : (count ?? 0);
}

/** Every note in the schedule, soonest first. */
export async function listReviews(): Promise<ReviewRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("note_reviews").select(COLUMNS).order("due_on", { ascending: true }).limit(500);
  if (error) throw new Error(`Could not load reviews: ${error.message}`);
  return (data ?? []) as unknown as ReviewRow[];
}

export async function getReview(noteId: string): Promise<Pick<ReviewRow, "note_id" | "step" | "due_on" | "last_reviewed_on" | "review_count"> | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("note_reviews").select("note_id,step,due_on,last_reviewed_on,review_count").eq("note_id", noteId).maybeSingle();
  if (error) return null;
  return data;
}

/** The next note that is due (other than the one just finished), oldest due date first. */
export async function nextDueNoteId(today: string, exceptId?: string): Promise<string | null> {
  const supabase = await createClient();
  let q = supabase.from("note_reviews").select("note_id").lte("due_on", today).order("due_on", { ascending: true }).limit(1);
  if (exceptId) q = q.neq("note_id", exceptId);
  const { data } = await q;
  return data?.[0]?.note_id ?? null;
}
