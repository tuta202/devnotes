"use client";

import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useReportQuizSuggestion } from "@/components/quiz-suggestion";
import { IconSparkle } from "@/components/restructure-dialog";
import { GRADE_LABEL, type ReviewGrade } from "@/lib/review";
import { MAX_ANSWER_CHARS, QUIZ_COUNTS, type Grade, type Verdict } from "@/lib/quiz";
import type { QuizStatus } from "@/lib/quiz-store";
import type { Usage } from "@/lib/ai";

type Summary = { points: number; total: number; percent: number; suggestion: ReviewGrade };
type Asked = { id: string; question: string; topic: string };
type Bank = { size: number; stale: boolean; generated: boolean; createdAt: string | null };

const VERDICT: Record<Verdict, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  correct: { label: "Correct", tone: "success" },
  partial: { label: "Partly", tone: "warning" },
  wrong: { label: "Not quite", tone: "danger" },
  skipped: { label: "Skipped", tone: "neutral" },
};
const SELF_MARKS: { verdict: Verdict; label: string }[] = [
  { verdict: "correct", label: "Got it" },
  { verdict: "partial", label: "Partly" },
  { verdict: "wrong", label: "Missed" },
];

const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

async function post<T>(path: string, body: object, signal: AbortSignal): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    const json = (await res.json().catch(() => null)) as ({ ok: true } & T) | { ok: false; error?: string } | null;
    if (!json || !json.ok) return { ok: false, error: (json && !json.ok && json.error) || "Something went wrong. Please try again." };
    return { ok: true, data: json as T };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return { ok: false, error: "" };
    return { ok: false, error: "Could not reach the server. Please try again." };
  }
}

/**
 * "Quiz me" for one saved note. The AI writes a set of questions for the note once and they are kept: a quiz picks some of
 * them (the ones that most need asking), so starting one costs nothing. You answer from memory, then either let the AI check
 * your answers against the note, or look at the saved answers and mark yourself (free). The result is recorded. It never
 * answers the reminder for you: it only says which answer it looks like.
 */
export function QuizPanel({ noteId, showReminderHint = false, initial }: { noteId: string; /** the three reminder buttons are on the same page: point at them */ showReminderHint?: boolean; initial?: QuizStatus }) {
  const [phase, setPhase] = useState<"idle" | "loading" | "answering" | "grading" | "revealing" | "selfcheck" | "saving" | "done">("idle");
  const [count, setCount] = useState<number>(5);
  const [status, setStatus] = useState<{ size: number; stale: boolean; last: QuizStatus["last"] }>({ size: initial?.size ?? 0, stale: initial?.stale ?? false, last: initial?.last ?? null });
  const [questions, setQuestions] = useState<Asked[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [references, setReferences] = useState<string[]>([]);
  const [marks, setMarks] = useState<(Verdict | null)[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [source, setSource] = useState<"ai" | "self">("ai");
  const [saved, setSaved] = useState(true);
  const [tokens, setTokens] = useState(0);
  const [wrote, setWrote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  // Without `initial` (the editor's dialog) the panel does not know yet whether questions are saved: it says so neutrally.
  const known = initial !== undefined || status.size > 0;
  const report = useReportQuizSuggestion();

  const controller = () => {
    abort.current?.abort();
    const c = new AbortController();
    abort.current = c;
    return c;
  };
  const finish = (s: Summary, from: "ai" | "self", g: Grade[], wasSaved: boolean) => {
    setGrades(g);
    setSummary(s);
    setSource(from);
    setSaved(wasSaved);
    if (wasSaved) setStatus((st) => ({ ...st, last: { points: s.points, total: s.total, at: new Date().toISOString(), source: from } }));
    report({ grade: s.suggestion, points: s.points, total: s.total });
    setPhase("done");
  };

  async function start(regenerate = false) {
    const c = controller();
    setPhase("loading");
    setError(null);
    setTokens(0);
    report(null); // a new quiz: the old suggestion no longer describes what you remember
    const r = await post<{ questions: Asked[]; bank: Bank; usage: Usage }>("/admin/ai/quiz", { note_id: noteId, count, regenerate }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("idle");
      return;
    }
    setTokens(r.data.usage.total);
    setWrote(r.data.bank.generated);
    setStatus((st) => ({ ...st, size: r.data.bank.size, stale: r.data.bank.stale }));
    setQuestions(r.data.questions);
    setAnswers(r.data.questions.map(() => ""));
    setPhase("answering");
  }

  /** New questions replace the saved ones together with their history (what was asked, how it went): ask before throwing that away. */
  function writeNew() {
    if ((status.size > 0 || !known) && !window.confirm("Write new questions? The saved questions are replaced, and so is the record of how you answered them. This uses tokens.")) return;
    void start(true);
  }

  async function checkWithAi() {
    const c = controller();
    setPhase("grading");
    setError(null);
    const items = questions.map((q, i) => ({ question_id: q.id, answer: answers[i] ?? "" }));
    const r = await post<{ grades: Grade[]; summary: Summary; usage: Usage; saved: boolean }>("/admin/ai/quiz/grade", { note_id: noteId, items }, c.signal);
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
    const r = await post<{ references: string[] }>("/admin/ai/quiz/answers", { note_id: noteId, question_ids: questions.map((q) => q.id) }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("answering");
      return;
    }
    setReferences(r.data.references);
    setMarks(questions.map(() => null));
    setPhase("selfcheck");
  }

  async function saveSelf() {
    const c = controller();
    setPhase("saving");
    setError(null);
    const items = questions.map((q, i) => ({ question_id: q.id, answer: answers[i] ?? "", verdict: marks[i] ?? "skipped" }));
    const r = await post<{ grades: Grade[]; summary: Summary }>("/admin/ai/quiz/self", { note_id: noteId, items }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("selfcheck");
      return;
    }
    finish(r.data.summary, "self", r.data.grades, true);
  }

  const busy = phase === "loading" || phase === "grading" || phase === "revealing" || phase === "saving";
  const home = phase === "idle" || phase === "done";
  const answered = (i: number) => (answers[i] ?? "").trim() !== "";

  return (
    <div className="space-y-4">
      {home && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => void start(false)}>
              <IconSparkle className="size-4" /> {phase === "done" ? "Another quiz" : "Quiz me"}
            </Button>
            <label className="flex items-center gap-1.5 text-meta text-fg-muted">
              Questions
              <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="h-9 rounded-lg border border-border bg-surface px-2 text-meta text-fg">
                {QUIZ_COUNTS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {(status.size > 0 || !known) && (
              <Button type="button" variant="secondary" size="sm" onClick={writeNew} title="Asks the AI for a fresh set of questions and replaces the saved ones (uses tokens)">
                Write new questions
              </Button>
            )}
          </div>
          {status.size > 0 && count > status.size && (
            <p role="status" className="text-label text-warning-fg">
              Only {status.size} question{status.size === 1 ? " is" : "s are"} saved for this post, so a quiz asks {status.size}, not {count}. The number saved follows the length of the post (about one per 120 words, at least 6).
            </p>
          )}
          <p className="text-label text-fg-muted">
            {status.size > 0
              ? `${status.size} questions are saved for this post, so starting a quiz costs nothing.`
              : known
                ? "The first quiz has the AI write a set of questions about this post (it uses tokens). Later quizzes reuse them for free."
                : "Questions are written by the AI once per post and reused after that. The first quiz of a post uses tokens; later ones start for free."}
            {status.last && ` Last quiz: ${status.last.points} of ${status.last.total} on ${when(status.last.at)}${status.last.source === "self" ? " (marked by you)" : ""}.`} Based on the saved version of the post; the AI is called only when you ask for it.
          </p>
          {status.stale && (
            <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
              <span className="min-w-0 flex-1">This post was edited after these questions were written, so some may be out of date.</span>
              <Button type="button" size="sm" variant="secondary" onClick={writeNew}>
                Write new questions
              </Button>
            </div>
          )}
        </div>
      )}

      {busy && (
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="text-meta text-fg-muted">
            {phase === "loading" ? "Getting questions…" : phase === "grading" ? "Checking your answers…" : phase === "revealing" ? "Getting the answers…" : "Saving…"}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              abort.current?.abort();
              setPhase(phase === "loading" ? "idle" : phase === "revealing" ? "answering" : phase === "grading" ? "answering" : "selfcheck");
            }}
          >
            Cancel
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {error}
        </p>
      )}

      {(phase === "answering" || phase === "grading" || phase === "revealing") && (
        <div className="space-y-4">
          {wrote && <p className="rounded-lg bg-surface-2 px-3 py-2 text-meta text-fg-muted">New questions were written and saved ({status.size} in all); this quiz asks {questions.length} of them.</p>}
          {questions.length < count && (
            <p role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
              This quiz has {questions.length} question{questions.length === 1 ? "" : "s"}, not the {count} you chose: only {status.size} are saved for this post. A longer post gets more.
            </p>
          )}
          <p className="text-meta text-fg-muted">Answer from memory, in your own words. Leave one empty to skip it.</p>
          <ol className="space-y-4">
            {questions.map((q, i) => (
              <li key={q.id} className="space-y-1.5">
                <p className="text-meta font-medium text-fg">
                  {i + 1}. {q.question} {q.topic && <Badge className="ml-1 align-middle">{q.topic}</Badge>}
                </p>
                <Textarea
                  value={answers[i] ?? ""}
                  onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
                  rows={3}
                  maxLength={MAX_ANSWER_CHARS}
                  disabled={busy}
                  aria-label={`Answer to question ${i + 1}`}
                  className="min-h-0 text-meta"
                />
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => void checkWithAi()} disabled={busy}>
              <IconSparkle className="size-4" /> Check with AI
            </Button>
            <Button type="button" variant="secondary" onClick={() => void showAnswers()} disabled={busy} title="Shows the saved answers so you can mark yourself. No AI, no tokens.">
              Show answers (free)
            </Button>
          </div>
        </div>
      )}

      {(phase === "selfcheck" || phase === "saving") && (
        <div className="space-y-4">
          <p className="text-meta text-fg-muted">Compare with the saved answers and mark yourself. No AI is used for this.</p>
          <ol className="space-y-3">
            {questions.map((q, i) => (
              <li key={q.id} className="space-y-1.5 rounded-xl border border-border p-3 text-meta">
                <p className="font-medium text-fg">
                  {i + 1}. {q.question}
                </p>
                <p className="whitespace-pre-wrap break-words text-fg-muted">
                  <span className="font-medium">You: </span>
                  {answered(i) ? answers[i] : "(no answer)"}
                </p>
                <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-fg-muted">
                  <span className="font-medium text-fg">From your note: </span>
                  {references[i] || "(no saved answer)"}
                </p>
                <div role="group" aria-label={`How did you do on question ${i + 1}?`} className="flex flex-wrap gap-1.5 pt-0.5">
                  {SELF_MARKS.map((m) => (
                    <button
                      key={m.verdict}
                      type="button"
                      aria-pressed={marks[i] === m.verdict}
                      onClick={() => setMarks((cur) => cur.map((x, j) => (j === i ? m.verdict : x)))}
                      className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${marks[i] === m.verdict ? "bg-brand text-on-brand" : "bg-surface-2 text-fg-muted hover:text-fg"}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <Button type="button" onClick={() => void saveSelf()} disabled={phase === "saving" || marks.some((m) => m === null)}>
            Save my marks
          </Button>
        </div>
      )}

      {phase === "done" && summary && (
        <div className="space-y-4">
          <div role="status" className="rounded-xl bg-surface-2 px-4 py-3 text-meta">
            <p className="text-card font-semibold text-fg">
              {summary.points} of {summary.total} ({summary.percent}%)
            </p>
            <p className="text-fg-muted">
              That looks like “{GRADE_LABEL[summary.suggestion]}”.{showReminderHint ? " That button is outlined below. You still choose: the quiz does not change your schedule." : ""}
            </p>
            {!saved && <p className="mt-1 text-warning-fg">The result could not be saved, so it will not count for the next quiz.</p>}
          </div>
          <ol className="space-y-3">
            {questions.map((q, i) => {
              const g = grades[i];
              if (!g) return null;
              return (
                <li key={q.id} className="space-y-1.5 rounded-xl border border-border p-3 text-meta">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-fg">
                    <span>
                      {i + 1}. {q.question}
                    </span>
                    <Badge tone={VERDICT[g.verdict].tone}>{VERDICT[g.verdict].label}</Badge>
                  </p>
                  <p className="whitespace-pre-wrap break-words text-fg-muted">
                    <span className="font-medium">You: </span>
                    {answered(i) ? answers[i] : "(no answer)"}
                  </p>
                  {g.feedback && <p className="text-fg">{g.feedback}</p>}
                  {g.reference && (
                    <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-fg-muted">
                      <span className="font-medium text-fg">From your note: </span>
                      {g.reference}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="text-label text-fg-muted">
            {source === "self" ? "Marked by you: no tokens used." : `${tokens.toLocaleString("en-US")} tokens used for this quiz.`}
          </p>
        </div>
      )}
    </div>
  );
}
