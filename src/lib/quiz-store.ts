import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import type { BankQuestion, QuizQuestion, Verdict } from "@/lib/quiz";

/**
 * Where "Quiz me" keeps its questions and results (tables note_quiz_questions and note_quiz_attempts). Everything goes
 * through the administrator's own session: the tables can only be read by an admin, and are written only by two database
 * functions that check it again (replace_quiz_bank, record_quiz_attempt).
 */

/** What identifies a version of a note's text: when it differs from the bank's, the note was edited after the questions were written. */
export const contentHash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

export type BankRow = BankQuestion & { content_hash: string; created_at: string };

const fail = (what: string, message: string): never => {
  throw new Error(`quiz store: ${what}: ${message}`);
};

/** The saved questions of a note, in the order they were written. */
export async function loadBank(noteId: string): Promise<BankRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("note_quiz_questions")
    .select("id,question,topic,reference,asked_count,last_asked_at,last_verdict,content_hash,created_at")
    .eq("note_id", noteId)
    .order("position", { ascending: true });
  if (error) fail("load questions", error.message);
  return data as BankRow[];
}

/** Replace the note's questions with new ones, written from the text whose hash is given. All or nothing. */
export async function replaceBank(noteId: string, hash: string, questions: QuizQuestion[]): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("replace_quiz_bank", { p_note_id: noteId, p_hash: hash, p_questions: questions });
  if (error) fail("replace questions", error.message);
}

export type AttemptItem = { question_id: string; question: string; answer: string; verdict: Verdict; feedback: string; reference: string };

/** Record one quiz: the database works out the score and tells each question how it went. */
export async function recordAttempt(noteId: string, source: "ai" | "self", items: AttemptItem[]): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_quiz_attempt", { p_note_id: noteId, p_source: source, p_items: items });
  if (error) fail("record quiz", error.message);
}

export type QuizStatus = {
  /** Questions saved for the note (0: none yet) */
  size: number;
  /** The note was edited after they were written */
  stale: boolean;
  createdAt: string | null;
  last: { points: number; total: number; at: string; source: "ai" | "self" } | null;
};

/** What the quiz panel shows before anything is clicked: how many questions are saved, whether they are out of date, and the last result. */
export async function quizStatus(noteId: string, noteText: string): Promise<QuizStatus> {
  const supabase = await createClient();
  const [bank, last] = await Promise.all([
    loadBank(noteId),
    supabase.from("note_quiz_attempts").select("points,total,created_at,source").eq("note_id", noteId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (last.error) fail("load last quiz", last.error.message);
  const hash = contentHash(noteText.trim());
  const row = last.data as { points: number | string; total: number; created_at: string; source: "ai" | "self" } | null;
  return {
    size: bank.length,
    stale: bank.length > 0 && bank[0].content_hash !== hash,
    createdAt: bank[0]?.created_at ?? null,
    last: row ? { points: Number(row.points), total: row.total, at: row.created_at, source: row.source } : null,
  };
}
