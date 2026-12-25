"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { emptyAnswer, type AskedQuestion } from "@/components/quiz-kinds-ui";
import { useReportQuizSuggestion } from "@/components/quiz-suggestion";
import type { Usage } from "@/lib/ai";
import type { Grade, Verdict } from "@/lib/quiz";
import { post, type Summary } from "./quiz-api";
import type { Phase } from "./quiz-phase";

type Args = {
  noteId: string;
  setPhase: Dispatch<SetStateAction<Phase>>;
  setError: Dispatch<SetStateAction<string | null>>;
  controller: () => AbortController;
  /** A quiz is about to start: what the last write reported no longer matters. */
  onStart: () => void;
  /** The saved questions or how they went may have changed. */
  reload: () => Promise<boolean>;
};

/** One quiz from start to result: the questions, what was answered, and checking by the AI or by hand. */
export function useQuizRun({ noteId, setPhase, setError, controller, onStart, reload }: Args) {
  const report = useReportQuizSuggestion();
  const [questions, setQuestions] = useState<AskedQuestion[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [references, setReferences] = useState<string[]>([]);
  /** How each question the app checks by itself went, once "Show answers" has been pressed (null: the person marks it). */
  const [coded, setCoded] = useState<(Grade | null)[]>([]);
  const [marks, setMarks] = useState<(Verdict | null)[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [source, setSource] = useState<"ai" | "self">("ai");
  const [saved, setSaved] = useState(true);
  const [tokens, setTokens] = useState(0);

  const finish = (s: Summary, from: "ai" | "self", g: Grade[], wasSaved: boolean) => {
    setGrades(g);
    setSummary(s);
    setSource(from);
    setSaved(wasSaved);
    report(s.suggestion ? { grade: s.suggestion, points: s.points, total: s.total } : null);
    setPhase("done");
    if (wasSaved) void reload(); // the list shows how each question went
  };

  const answered = () => questions.map((q, i) => ({ question_id: q.id, answer: answers[i] ?? emptyAnswer(q) }));

  /** Start a quiz from the saved questions: free, no AI. */
  async function start(choice: object) {
    const c = controller();
    setPhase("starting");
    setError(null);
    onStart();
    report(null); // a new quiz: the old suggestion no longer describes what you remember
    const r = await post<{ questions: AskedQuestion[] }>("/admin/ai/quiz", { note_id: noteId, ...choice }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("home");
      void reload();
      return;
    }
    setTokens(0);
    setQuestions(r.data.questions);
    setAnswers(r.data.questions.map(emptyAnswer));
    setPhase("answering");
  }

  async function checkWithAi() {
    const c = controller();
    setPhase("grading");
    setError(null);
    const r = await post<{ grades: Grade[]; summary: Summary; usage: Usage; saved: boolean }>("/admin/ai/quiz/grade", { note_id: noteId, items: answered() }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("answering");
      return;
    }
    setTokens((t) => t + r.data.usage.total);
    finish(r.data.summary, "ai", r.data.grades, r.data.saved);
  }

  async function showAnswers() {
    const c = controller();
    setPhase("revealing");
    setError(null);
    const r = await post<{ references: string[]; grades: (Grade | null)[] }>("/admin/ai/quiz/answers", { note_id: noteId, items: answered() }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("answering");
      return;
    }
    setReferences(r.data.references);
    setCoded(r.data.grades);
    // The app has already marked the questions it checks itself: only the open ones are left to the person.
    setMarks(r.data.grades.map((g) => g?.verdict ?? null));
    setPhase("selfcheck");
  }

  async function saveSelf() {
    const c = controller();
    setPhase("saving");
    setError(null);
    const items = answered().map((item, i) => ({ ...item, verdict: marks[i] ?? "skipped" }));
    const r = await post<{ grades: Grade[]; summary: Summary }>("/admin/ai/quiz/self", { note_id: noteId, items }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("selfcheck");
      return;
    }
    finish(r.data.summary, "self", r.data.grades, true);
  }

  return { questions, answers, setAnswers, references, coded, marks, setMarks, grades, summary, source, saved, tokens, start, checkWithAi, showAnswers, saveSelf };
}
