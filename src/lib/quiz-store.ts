import "server-only";
import { createHash } from "node:crypto";
import { isWriting } from "@/lib/quiz-lock";
import { createClient } from "@/lib/supabase/server";
import { QUIZ_KINDS, QUIZ_MAX_CHARS, QUIZ_MIN_CHARS, allocateQuestions, outdatedFlags, splitIntoGroups, type BankQuestion, type QuizKind, type StoredQuestion, type Verdict } from "@/lib/quiz";
import { kindCounts } from "@/lib/quiz-kinds";
import { wordCount } from "@/lib/restructure";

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

/** The saved questions of a note: the open ones, then the blanks, then the multiple-choice ones, each in the order they were written. */
export async function loadBank(noteId: string): Promise<BankRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("note_quiz_questions")
    .select("id,kind,data,question,topic,reference,source,asked_count,last_asked_at,last_verdict,content_hash,created_at")
    .eq("note_id", noteId)
    .order("position", { ascending: true });
  if (error) fail("load questions", error.message);
  const rank = (k: QuizKind) => QUIZ_KINDS.indexOf(k);
  return (data as BankRow[]).map((q, i) => ({ q, i })).sort((a, b) => rank(a.q.kind) - rank(b.q.kind) || a.i - b.i).map((x) => x.q);
}

/** Replace the questions of ONE kind of the note, written from the text whose hash is given (the other kinds stay). All or nothing. */
export async function replaceKind(noteId: string, kind: QuizKind, hash: string, questions: StoredQuestion[]): Promise<void> {
  const supabase = await createClient();
  const rows = questions.map((q) => ({ question: q.question, topic: q.topic, reference: q.reference, source: q.source, data: q.data ?? {} }));
  const { error } = await supabase.rpc("replace_quiz_kind", { p_note_id: noteId, p_kind: kind, p_hash: hash, p_questions: rows });
  if (error) fail("replace questions", error.message);
}

export type AttemptItem = { question_id: string; question: string; answer: string; verdict: Verdict; feedback: string; reference: string };

/** Record one quiz: the database works out the score and tells each question how it went. `source`: "ai" when the model checked some answers, "self" when the person marked some, "auto" when the app checked everything. */
export async function recordAttempt(noteId: string, source: "ai" | "self" | "auto", items: AttemptItem[]): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_quiz_attempt", { p_note_id: noteId, p_source: source, p_items: items });
  if (error) fail("record quiz", error.message);
}

/** A saved question as the person sees it before answering: no reference answer (that appears only after they have answered). */
export type BankView = {
  id: string;
  kind: QuizKind;
  question: string;
  topic: string;
  asked_count: number;
  last_asked_at: string | null;
  last_verdict: Verdict | null;
  /** The text the question was written from has changed (true), is as it was (false), or is not known (null: saved before passages were kept). */
  outdated: boolean | null;
};

export type QuizOverview = {
  /** Questions saved for the note (0: none yet) */
  size: number;
  /** The note was edited after they were written */
  stale: boolean;
  createdAt: string | null;
  questions: BankView[];
  last: { points: number; total: number; at: string; source: "ai" | "self" | "auto" } | null;
  /** The AI is writing the questions of this note right now (started here earlier, or in another window): do not offer to start again. */
  generating: boolean;
  /** What writing the questions would take, so the cost is known before the click: how many questions, in how many AI calls. */
  plan: { questions: number; calls: number; tooShort: boolean; tooLong: boolean };
  /** For each kind: how many are saved, and what writing them would take (questions to keep, AI calls). */
  kinds: Record<QuizKind, { saved: number; questions: number; calls: number }>;
};

/** What the quiz panel shows before anything is clicked: the saved questions with how each went, whether they are out of date, the last result and what writing them would cost. */
export async function quizOverview(noteId: string, noteText: string): Promise<QuizOverview> {
  const supabase = await createClient();
  const [bank, last] = await Promise.all([
    loadBank(noteId),
    supabase.from("note_quiz_attempts").select("points,total,created_at,source").eq("note_id", noteId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (last.error) fail("load last quiz", last.error.message);
  const text = noteText.trim();
  const hash = contentHash(text);
  const row = last.data as { points: number | string; total: number; created_at: string; source: "ai" | "self" | "auto" } | null;
  const flags = outdatedFlags(bank.map((q) => q.source), text);
  const groups = text.length >= QUIZ_MIN_CHARS && text.length <= QUIZ_MAX_CHARS ? splitIntoGroups(text) : [];
  const words = groups.map(wordCount);
  const saved = (k: QuizKind) => bank.filter((q) => q.kind === k).length;
  const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
  return {
    size: bank.length,
    generating: isWriting(noteId),
    stale: bank.some((q) => q.content_hash !== hash),
    createdAt: bank[0]?.created_at ?? null,
    questions: bank.map((q, i) => ({ id: q.id, kind: q.kind, question: q.question, topic: q.topic, asked_count: q.asked_count, last_asked_at: q.last_asked_at, last_verdict: q.last_verdict, outdated: flags[i] })),
    last: row ? { points: Number(row.points), total: row.total, at: row.created_at, source: row.source } : null,
    // Open and multiple-choice questions take two calls per group: the writing, then the check of their answers (quiz-check.ts).
    plan: {
      questions: sum(allocateQuestions(words)),
      calls: groups.length * 2,
      tooShort: text.length < QUIZ_MIN_CHARS,
      tooLong: text.length > QUIZ_MAX_CHARS,
    },
    kinds: {
      essay: { saved: saved("essay"), questions: sum(allocateQuestions(words)), calls: groups.length * 2 },
      blank: { saved: saved("blank"), questions: sum(kindCounts("blank", words)), calls: groups.length },
      choice: { saved: saved("choice"), questions: sum(kindCounts("choice", words)), calls: groups.length * 2 },
    },
  };
}
