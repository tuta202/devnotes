"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useReportQuizSuggestion } from "@/components/quiz-suggestion";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { IconSparkle } from "@/components/restructure-dialog";
import { GRADE_LABEL, type ReviewGrade } from "@/lib/review";
import { AnswerField, CheckedDetail, KindBadge, ReadPoint, WritePicker, emptyAnswer, isFilled, showAnswer, type AskedQuestion } from "@/components/quiz-kinds-ui";
import { MIN_QUESTIONS_TO_SUGGEST, QUIZ_KINDS, QUIZ_MAX_ITEMS, type Grade, type QuizKind, type Verdict } from "@/lib/quiz";
import type { QuizOverview } from "@/lib/quiz-store";
import type { LeftOut, LeftOutReason } from "@/lib/quiz-check";
import type { Usage } from "@/lib/ai";

type Summary = { points: number; total: number; percent: number; suggestion: ReviewGrade | null };
type Asked = AskedQuestion;
/**
 * What a write run reports for one kind: how many were saved, and what was written but not saved, in three separate counts: `dropped`
 * failed the app's own checks, `unconfirmed` (listed in `leftOut`) failed the AI check of the answer, `surplus` passed but was not needed.
 */
type KindReport = { wrote: number; dropped: number; surplus?: number; missed?: number; /** left out because the AI check could not confirm the answer from the post */ unconfirmed?: number; leftOut?: LeftOut[] };
/** A sentence of the write report: a warning (something was lost or failed) or plain information. */
type WriteNote = { text: string; tone: "warning" | "info" };
/** A question the check left out, with its kind: shown once after writing, never saved (closing the panel forgets it). */
type LeftOutItem = LeftOut & { kind: QuizKind };
type WriteReport = { wrote: number; perKind?: Partial<Record<QuizKind, KindReport>>; failed?: Partial<Record<QuizKind, string>>; overview: QuizOverview; usage: Usage };
type Phase = "loading" | "loadfailed" | "home" | "writing" | "starting" | "answering" | "grading" | "revealing" | "selfcheck" | "saving" | "done";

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
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function post<T>(path: string, body: object, signal: AbortSignal): Promise<{ ok: true; data: T } | { ok: false; error: string; code?: string }> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    const json = (await res.json().catch(() => null)) as ({ ok: true } & T) | { ok: false; error?: string; code?: string } | null;
    if (!json || !json.ok) return { ok: false, error: (json && !json.ok && json.error) || "Something went wrong. Please try again.", code: (json && !json.ok && json.code) || undefined };
    return { ok: true, data: json as T };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return { ok: false, error: "" };
    return { ok: false, error: "Could not reach the server. Please try again." };
  }
}

type Written = Awaited<ReturnType<typeof post<WriteReport>>>;

const KIND_WORD: Record<QuizKind, string> = { essay: "open", blank: "fill-in-the-blank", choice: "multiple-choice" };
/** The sentences that tell what a write run did: what was saved, what was left out, what failed. */
function describeWrite(r: Pick<WriteReport, "perKind" | "failed">): WriteNote[] {
  const notes: WriteNote[] = [];
  const warn = (text: string) => notes.push({ text, tone: "warning" });
  // Kind by kind in the order of the picker, each with its counts in the order they happen: bad ones out first, then the extra cut.
  for (const k of QUIZ_KINDS) {
    const v = r.perKind?.[k];
    if (!v) continue;
    const some = (n: number) => plural(n, "suggested " + KIND_WORD[k] + " question");
    if (v.dropped > 0) warn(`${some(v.dropped)} ${v.dropped === 1 ? "was" : "were"} left out because ${v.dropped === 1 ? "it" : "they"} did not match the post closely enough.`);
    if (v.unconfirmed) warn(`${some(v.unconfirmed)} ${v.unconfirmed === 1 ? "was" : "were"} left out because a check could not confirm ${v.unconfirmed === 1 ? "its answer" : "their answers"} from the post.`);
    if (v.surplus) notes.push({ text: `${plural(v.surplus, "good " + KIND_WORD[k] + " question")} ${v.surplus === 1 ? "was" : "were"} not needed: the AI is asked for a few more than are kept, so there is enough left after the checks.`, tone: "info" });
    if (v.missed) warn(`${plural(v.missed, "part")} of the post got no ${KIND_WORD[k]} questions because the AI could not write them. The rest were saved; writing again replaces the whole set.`);
  }
  for (const [k, v] of Object.entries(r.failed ?? {}) as [QuizKind, string][]) warn(`The ${KIND_WORD[k]} questions were not written: ${v}`);
  return notes;
}

/** Every question the check left out in a write run, kind by kind in the order of QUIZ_KINDS. */
const leftOutOf = (r: Pick<WriteReport, "perKind">): LeftOutItem[] => QUIZ_KINDS.flatMap((k) => (r.perKind?.[k]?.leftOut ?? []).map((x) => ({ ...x, kind: k })));

const LEFT_OUT_REASON: Record<LeftOutReason, { label: string; tone: "danger" | "warning" | "neutral" }> = {
  contradicts: { label: "Goes against the post", tone: "danger" },
  unsupported: { label: "Not in the post", tone: "warning" },
  no_verdict: { label: "The check gave no answer", tone: "neutral" },
  no_passage: { label: "No passage to check against", tone: "neutral" },
};

/**
 * The questions the check left out, folded away under the write report: each with the answer the AI wrote, why it was left out and the
 * passage of the note it was compared with, so the person can see for themselves whether the check was right. Not saved anywhere.
 */
function LeftOutList({ items }: { items: LeftOutItem[] }) {
  if (items.length === 0) return null;
  return (
    <details className="rounded-lg border border-border px-3 py-2 text-meta">
      <summary className="cursor-pointer py-1 font-medium text-fg">Show what was left out ({items.length})</summary>
      <p className="mt-1 text-label text-fg-muted">Shown only now: closing this panel forgets the list. These questions were not saved and will never be asked.</p>
      <ol className="mt-2 space-y-3">
        {items.map((x, i) => (
          <li key={i} className="space-y-1.5 border-t border-border pt-2 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <KindBadge kind={x.kind} />
              <Badge tone={LEFT_OUT_REASON[x.reason].tone}>{LEFT_OUT_REASON[x.reason].label}</Badge>
            </div>
            <p className="font-medium text-fg">{x.question}</p>
            <p className="text-fg-muted">
              <span className="font-medium text-fg">AI&apos;s answer:</span> {x.answer}
            </p>
            {x.source && (
              <div>
                <p className="text-label font-medium text-fg">Your note says:</p>
                <p className="mt-0.5 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-surface-2 px-2 py-1.5 text-label text-fg-muted">{x.source}</p>
              </div>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}

/**
 * Questions being written from this browser tab, by note. Closing the window does not stop them (the server finishes and saves), so a
 * panel opened again for the same note attaches to the run instead of offering to start another one.
 */
const writingNow = new Map<string, { abort: AbortController; done: Promise<Written> }>();
/** How often a panel asks the server whether a run started elsewhere (another window, a page that was reloaded) has finished. */
const POLL_MS = 4000;

/**
 * "Quiz me" for one saved note.
 *
 * The questions are written ONCE by the AI (on an explicit click that says what it costs) and kept. Opening the panel shows what
 * there is: no questions yet, or the saved ones with how each went. A quiz is made from them: tick the questions you want, or choose
 * how many (at random, or the ones that most need asking first). Starting a quiz is free. You answer from memory, then either let
 * the AI check your answers against the note, or look at the saved answers and mark yourself (free). The result is recorded. It never
 * answers the reminder for you: it only says which answer it looks like.
 */
export function QuizPanel({ noteId, showReminderHint = false, initial, onWorkChange }: { noteId: string; /** told when closing the window would lose something: answers being checked, or answers typed and not checked yet */ onWorkChange?: (working: boolean) => void; /** the three reminder buttons are on the same page: point at them */ showReminderHint?: boolean; /** what the page already knows; without it the panel asks the server when it opens */ initial?: QuizOverview }) {
  const [overview, setOverview] = useState<QuizOverview | null>(initial ?? null);
  const [phase, setPhase] = useState<Phase>(initial ? (initial.generating || writingNow.has(noteId) ? "writing" : "home") : "loading");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [countText, setCountText] = useState("5");
  const [random, setRandom] = useState(false);
  const [wrote, setWrote] = useState<{ count: number; tokens: number | null; notes: WriteNote[]; leftOut: LeftOutItem[] } | null>(null);
  /** The "which kinds" chooser is open (when questions are already saved; with none saved it is always shown). */
  const [picker, setPicker] = useState(false);
  /** Kinds left out of a quiz chosen by number (every kind is in by default). */
  const [leftOut, setLeftOut] = useState<Set<QuizKind>>(new Set());
  /** How each question the app checks by itself went, once "Show answers" has been pressed (null: the person marks it). */
  const [coded, setCoded] = useState<(Grade | null)[]>([]);
  /** The server said another run is already writing them (started in another window): wait for it. */
  const [elsewhere, setElsewhere] = useState(false);
  const [questions, setQuestions] = useState<Asked[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [references, setReferences] = useState<string[]>([]);
  const [marks, setMarks] = useState<(Verdict | null)[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [source, setSource] = useState<"ai" | "self">("ai");
  const [saved, setSaved] = useState(true);
  const [tokens, setTokens] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const report = useReportQuizSuggestion();

  const controller = () => {
    abort.current?.abort();
    const c = new AbortController();
    abort.current = c;
    return c;
  };

  /** The saved questions and how they went, from the database (no AI). */
  async function loadOverview(): Promise<boolean> {
    const c = controller();
    const r = await post<{ overview: QuizOverview }>("/admin/ai/quiz/bank", { note_id: noteId }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      return false;
    }
    setOverview(r.data.overview);
    // A question that is no longer saved cannot stay ticked.
    setSelected((cur) => new Set([...cur].filter((id) => r.data.overview.questions.some((q) => q.id === id))));
    return true;
  }

  // Opened without what the page knows (the editor's dialog): ask the server once.
  useEffect(() => {
    if (initial) return;
    const c = new AbortController();
    void post<{ overview: QuizOverview }>("/admin/ai/quiz/bank", { note_id: noteId }, c.signal).then((r) => {
      if (c.signal.aborted) return; // closed, or the effect ran again
      if (r.ok) {
        setOverview(r.data.overview);
        setPhase(r.data.overview.generating || writingNow.has(noteId) ? "writing" : "home");
      } else {
        if (r.error) setError(r.error);
        setPhase("loadfailed");
      }
    });
    return () => c.abort();
  }, [initial, noteId]);

  // Closing the window drops what is in flight (checking answers, getting a quiz) the way the other AI dialogs do. Writing the questions
  // is the exception: the server finishes it and saves, and the panel shows it again when it is opened.
  useEffect(() => {
    return () => abort.current?.abort();
  }, []);

  // While the questions are being written: follow the run started from this tab (it may have been started before this panel was opened) …
  const since = overview?.createdAt ?? null;
  const remote = phase === "writing" && (elsewhere || !writingNow.has(noteId)); // started somewhere this panel cannot reach: it can only wait for it
  useEffect(() => {
    if (phase !== "writing") return;
    const run = writingNow.get(noteId);
    if (!run) return;
    let live = true;
    void run.done.then((r) => {
      if (!live) return;
      if (r.ok) {
        setOverview(r.data.overview);
        setSelected(new Set());
        setWrote({ count: r.data.wrote, tokens: r.data.usage.total, notes: describeWrite(r.data), leftOut: leftOutOf(r.data) });
        setPhase("home");
      } else if (r.code === "busy") {
        setElsewhere(true); // another window is writing them: wait for that one
      } else {
        if (r.error) setError(r.error);
        setPhase("home");
      }
    });
    return () => {
      live = false;
    };
  }, [phase, noteId]);

  // … or, when it was started elsewhere (another window, a page that was reloaded), ask the server now and then until it is done.
  useEffect(() => {
    if (!remote) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poller = new AbortController();
    const check = async () => {
      const r = await post<{ overview: QuizOverview }>("/admin/ai/quiz/bank", { note_id: noteId }, poller.signal);
      if (!live) return;
      if (!r.ok) {
        if (r.error) setError(r.error);
        setElsewhere(false);
        setPhase("home");
        return;
      }
      const o = r.data.overview;
      if (o.generating) {
        timer = setTimeout(() => void check(), POLL_MS);
        return;
      }
      setOverview(o);
      setSelected(new Set());
      setElsewhere(false);
      if (o.createdAt !== since) setWrote({ count: o.size, tokens: null, notes: [], leftOut: [] }); // the report of a run started elsewhere is not known here
      else setError("The questions were not written this time. You can try again.");
      setPhase("home");
    };
    timer = setTimeout(() => void check(), 1500);
    return () => {
      live = false;
      clearTimeout(timer);
      poller.abort();
    };
  }, [remote, noteId, since]);

  // Work that closing the window would throw away: a check in flight, or answers typed and not checked or saved yet (the questions being written are kept either way).
  const working =
    phase === "grading" || phase === "revealing" || phase === "saving" || ((phase === "answering" || phase === "selfcheck") && questions.some((q, i) => isFilled(q, answers[i] ?? "")));
  useLeaveWarning(working, "Your answers have not been checked yet. Leave this page and lose them?");
  useEffect(() => {
    onWorkChange?.(working);
    return () => onWorkChange?.(false);
  }, [working, onWorkChange]);

  const size = overview?.size ?? 0;
  const kindsSaved = QUIZ_KINDS.filter((k) => (overview?.kinds[k].saved ?? 0) > 0);
  const useKinds = kindsSaved.filter((k) => !leftOut.has(k));
  const filtered = kindsSaved.length > 1 && useKinds.length < kindsSaved.length;
  // Questions whose passage of the note has changed are left out of automatic choices (they can still be ticked).
  const outdatedN = overview?.questions.filter((q) => q.outdated === true).length ?? 0;
  const unknownN = overview?.questions.filter((q) => q.outdated === null).length ?? 0;
  const usable = (filtered ? overview?.questions.filter((q) => useKinds.includes(q.kind)).length ?? 0 : size) - (filtered ? overview?.questions.filter((q) => useKinds.includes(q.kind) && q.outdated === true).length ?? 0 : outdatedN);
  const maxCount = Math.min(usable, QUIZ_MAX_ITEMS);
  const parsedCount = Number.parseInt(countText, 10);
  const count = Number.isFinite(parsedCount) ? Math.min(maxCount, Math.max(1, parsedCount)) : Math.min(5, maxCount);
  const picking = selected.size > 0;
  const toAsk = picking ? selected.size : count;

  const finish = (s: Summary, from: "ai" | "self", g: Grade[], wasSaved: boolean) => {
    setGrades(g);
    setSummary(s);
    setSource(from);
    setSaved(wasSaved);
    report(s.suggestion ? { grade: s.suggestion, points: s.points, total: s.total } : null);
    setPhase("done");
    if (wasSaved) void loadOverview(); // the list shows how each question went
  };

  /** Write the questions of the chosen kinds with the AI. When some of those kinds are saved already, `replace` is what the confirmation sends. */
  function writeQuestions(kinds: QuizKind[], replace: boolean) {
    setPicker(false);
    setError(null);
    setWrote(null);
    setElsewhere(false);
    const c = new AbortController();
    const done = post<WriteReport>("/admin/ai/quiz/generate", { note_id: noteId, kinds, replace }, c.signal);
    const run = { abort: c, done };
    writingNow.set(noteId, run);
    void done.finally(() => {
      if (writingNow.get(noteId) === run) writingNow.delete(noteId);
    });
    setPhase("writing"); // the effect above follows the run until it ends
  }

  /** Start a quiz from the saved questions: free, no AI. */
  async function startQuiz() {
    const c = controller();
    setPhase("starting");
    setError(null);
    setWrote(null);
    report(null); // a new quiz: the old suggestion no longer describes what you remember
    const body = picking ? { note_id: noteId, question_ids: [...selected] } : { note_id: noteId, count, random, ...(filtered ? { kinds: useKinds } : {}) };
    const r = await post<{ questions: Asked[] }>("/admin/ai/quiz", body, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("home");
      void loadOverview();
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
    const items = questions.map((q, i) => ({ question_id: q.id, answer: answers[i] ?? emptyAnswer(q) }));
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
    const items = questions.map((q, i) => ({ question_id: q.id, answer: answers[i] ?? emptyAnswer(q) }));
    const r = await post<{ references: string[]; grades: (Grade | null)[] }>("/admin/ai/quiz/answers", { note_id: noteId, items }, c.signal);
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
    const items = questions.map((q, i) => ({ question_id: q.id, answer: answers[i] ?? emptyAnswer(q), verdict: marks[i] ?? "skipped" }));
    const r = await post<{ grades: Grade[]; summary: Summary }>("/admin/ai/quiz/self", { note_id: noteId, items }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      setPhase("selfcheck");
      return;
    }
    finish(r.data.summary, "self", r.data.grades, true);
  }

  const busy = phase === "starting" || phase === "writing" || phase === "grading" || phase === "revealing" || phase === "saving";
  const hasOpen = questions.some((q) => q.kind === "essay");
  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const plan = overview?.plan;


  return (
    <div className="space-y-4">
      {phase === "loading" && (
        <p role="status" className="text-meta text-fg-muted">
          Loading the saved questions…
        </p>
      )}

      {phase === "loadfailed" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setError(null);
              setPhase("loading");
              void loadOverview().then((ok) => setPhase(ok ? "home" : "loadfailed"));
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {phase === "home" && overview && plan && (
        <div className="space-y-4">
          {wrote && (
            <p role="status" className="rounded-lg bg-success-subtle px-3 py-2 text-meta text-success-fg">
              Wrote and saved {plural(wrote.count, "question")}
              {wrote.tokens !== null && ` (${wrote.tokens.toLocaleString("en-US")} tokens)`}. Choose how to use them below.
              {wrote.notes.map((n) => (
                <span key={n.text} className={cn("mt-1 block", n.tone === "warning" ? "text-warning-fg" : "text-fg-muted")}>
                  {n.text}
                </span>
              ))}
            </p>
          )}
          {wrote && <LeftOutList items={wrote.leftOut} />}

          {size === 0 ? (
            /* ── nothing saved yet ── */
            <div className="space-y-3 rounded-xl border border-dashed border-border px-4 py-4">
              <p className="text-card font-semibold text-fg">No questions yet for this post</p>
              {plan.tooShort ? (
                <p className="text-meta text-fg-muted">This post is too short to ask questions about. Write a little more first.</p>
              ) : plan.tooLong ? (
                <p className="text-meta text-fg-muted">This post is too long for a quiz (the limit is 60,000 characters).</p>
              ) : (
                <>
                  <p className="text-meta text-fg-muted">The AI reads the post and writes questions with the right answers taken from it. The questions are then saved: every quiz after that is free to start.</p>
                  <WritePicker overview={overview} disabled={busy} onWrite={writeQuestions} />
                </>
              )}
            </div>
          ) : (
            <>
              {/* ── what is saved ── */}
              <div className="space-y-1">
                <p className="text-card font-semibold text-fg">
                  {plural(size, "question")} saved
                  {overview.createdAt && <span className="text-meta font-normal text-fg-muted"> · written {when(overview.createdAt)}</span>}
                </p>
                <p className="text-meta text-fg-muted">
                  {overview.last ? `Last quiz: ${overview.last.points} of ${overview.last.total} on ${when(overview.last.at)}${overview.last.source === "self" ? " (marked by you)" : ""}.` : "You have not taken a quiz on this post yet."}
                </p>
              </div>

              {overview.stale && (
                <div role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
                  {outdatedN > 0
                    ? `This post was edited. ${plural(outdatedN, "question")} of ${size} ${outdatedN === 1 ? "was" : "were"} written from text that has changed (marked “Out of date” below); ${size - outdatedN === 0 ? "none is left that still matches" : `the other ${size - outdatedN} still match`}. Out-of-date questions are skipped when you choose a number; tick them to use them anyway.`
                    : unknownN === size
                      ? "This post was edited after these questions were written, so some may be out of date. You can still use them; or write new ones below."
                      : "This post was edited, but the text behind every question is unchanged. New text may not have any questions yet: write new questions to cover it."}
                </div>
              )}

              {/* ── the saved questions, which can be ticked ── */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-meta font-semibold text-fg">Questions</h3>
                  <div className="flex items-center gap-2 text-label text-fg-muted">
                    {picking ? <span>{selected.size} ticked</span> : <span>Tick the ones you want, or choose a number below</span>}
                    {size <= QUIZ_MAX_ITEMS && selected.size < size && (
                      <button type="button" onClick={() => setSelected(new Set(overview.questions.map((q) => q.id)))} className="font-medium text-fg hover:underline">
                        Tick all
                      </button>
                    )}
                    {picking && (
                      <button type="button" onClick={() => setSelected(new Set())} className="font-medium text-fg hover:underline">
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <ul className="max-h-80 divide-y divide-border overflow-auto rounded-xl border border-border" aria-label="Saved questions">
                  {overview.questions.map((q, i) => {
                    const v = q.last_verdict ? VERDICT[q.last_verdict] : null;
                    const blocked = !selected.has(q.id) && selected.size >= QUIZ_MAX_ITEMS;
                    return (
                      <li key={q.id}>
                        <label className={`flex items-start gap-2.5 px-3 py-2.5 text-meta ${blocked ? "opacity-60" : "cursor-pointer hover:bg-surface-2"}`}>
                          <input type="checkbox" checked={selected.has(q.id)} disabled={blocked} onChange={() => toggle(q.id)} className="mt-1 size-4 shrink-0 accent-brand" />
                          <span className="min-w-0 flex-1 space-y-1">
                            <span className="block break-words text-fg">
                              {i + 1}. {q.question}
                            </span>
                            <span className="flex flex-wrap items-center gap-1.5 text-label text-fg-muted">
                              {kindsSaved.length > 1 && <KindBadge kind={q.kind} />}
                              {q.topic && <Badge>{q.topic}</Badge>}
                              {q.outdated === true && <Badge tone="warning">Out of date</Badge>}
                              {q.asked_count === 0 || !v ? (
                                <Badge tone="info">Not asked yet</Badge>
                              ) : (
                                <>
                                  <Badge tone={v.tone}>{v.label}</Badge>
                                  <span>
                                    asked {q.asked_count}×{q.last_asked_at ? `, last ${when(q.last_asked_at)}` : ""}
                                  </span>
                                </>
                              )}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                {size > QUIZ_MAX_ITEMS && <p className="text-label text-fg-muted">A quiz takes at most {QUIZ_MAX_ITEMS} questions.</p>}
              </div>

              {/* ── how to take a quiz ── */}
              <div className="space-y-3 rounded-xl bg-surface-2 px-4 py-3">
                {picking ? (
                  <p className="text-meta text-fg">
                    Quiz on the <strong className="font-semibold">{plural(selected.size, "question")}</strong> you ticked.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {kindsSaved.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Kinds of question to include">
                        <span className="text-meta text-fg">Include</span>
                        {kindsSaved.map((k) => {
                          const on = !leftOut.has(k);
                          return (
                            <button
                              key={k}
                              type="button"
                              aria-pressed={on}
                              onClick={() =>
                                setLeftOut((cur) => {
                                  const next = new Set(cur);
                                  if (next.has(k)) next.delete(k);
                                  else if (kindsSaved.length - next.size > 1) next.add(k); // at least one kind stays
                                  return next;
                                })
                              }
                              className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${on ? "bg-brand text-on-brand" : "bg-surface text-fg-muted hover:text-fg"}`}
                            >
                              {on ? "✓ " : ""}
                              {k === "essay" ? "Open" : k === "blank" ? "Fill in the blank" : "Multiple choice"} ({overview.kinds[k].saved})
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <label className="flex items-center gap-2 text-meta text-fg">
                        How many questions
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={maxCount}
                          value={countText}
                          onChange={(e) => setCountText(e.target.value)}
                          onBlur={() => setCountText(String(count))}
                          className="h-9 w-16 rounded-lg border border-border bg-surface px-2 text-center text-meta text-fg"
                        />
                        <span className="text-fg-muted">of {usable}{outdatedN > 0 ? ` (${outdatedN} out of date skipped)` : ""}</span>
                      </label>
                      <div className="flex items-center gap-1.5" role="group" aria-label="Quick choices">
                        {[5, 10].filter((n) => n < maxCount).map((n) => (
                          <button key={n} type="button" onClick={() => setCountText(String(n))} className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${count === n ? "bg-brand text-on-brand" : "bg-surface text-fg-muted hover:text-fg"}`}>
                            {n}
                          </button>
                        ))}
                        <button type="button" onClick={() => setCountText(String(maxCount))} className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${count === maxCount ? "bg-brand text-on-brand" : "bg-surface text-fg-muted hover:text-fg"}`}>
                          {maxCount === usable ? "All" : `Most (${maxCount})`}
                        </button>
                      </div>
                    </div>
                    <label className="flex items-start gap-2 text-meta text-fg">
                      <input type="checkbox" checked={random} onChange={(e) => setRandom(e.target.checked)} className="mt-1 size-4 accent-brand" />
                      <span>
                        Pick at random
                        <span className="block text-label text-fg-muted">{random ? "Any of the questions that are up to date, in any order." : "Not asked yet or answered badly last time come first."}</span>
                      </span>
                    </label>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" onClick={() => void startQuiz()} disabled={busy || toAsk < 1}>
                    <IconSparkle className="size-4" /> Start quiz · {plural(toAsk, "question")}
                  </Button>
                  <span className="text-label text-fg-muted">Free: no AI is used to start.</span>
                </div>
              </div>

              {/* ── writing more or new questions: out of the way, and it asks before it replaces anything ── */}
              {picker ? (
                <div className="space-y-3 rounded-xl border border-border px-4 py-3">
                  <WritePicker overview={overview} disabled={busy || plan.tooShort || plan.tooLong} onWrite={writeQuestions} initial={QUIZ_KINDS.filter((k) => overview.kinds[k].saved === 0 && k !== "essay").slice(0, 1)} onCancel={() => setPicker(false)} />
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-label text-fg-muted">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPicker(true)} disabled={busy || plan.tooShort || plan.tooLong}>
                    Write questions…
                  </Button>
                  <span>{outdatedN > 0 ? `Recommended: ${plural(outdatedN, "question")} out of date.` : overview.stale ? "The post changed; the questions still match its text." : kindsSaved.length < QUIZ_KINDS.length ? "Add fill-in-the-blank or multiple-choice questions, or write a kind again." : "Only if these no longer fit the post."}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {phase === "writing" && (
        <div role="status" aria-live="polite" className="space-y-3 rounded-xl border border-border bg-surface-2 px-4 py-4">
          <p className="text-card font-semibold text-fg">Writing the questions…</p>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
            <div className="h-full w-2/5 rounded-full bg-brand motion-safe:animate-pulse" />
          </div>
          <p className="text-meta text-fg-muted">
            This can take up to a minute for a long post. You can close this window: the questions are saved when they are ready, and they will be here the next time you open it.
          </p>
          {!remote && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                const run = writingNow.get(noteId);
                run?.abort.abort(); // the server stops the call and saves nothing
                writingNow.delete(noteId);
                setPhase("home");
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      )}

      {busy && phase !== "writing" && (
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="text-meta text-fg-muted">
            {phase === "starting" ? "Getting the questions…" : phase === "grading" ? "Checking your answers…" : phase === "revealing" ? "Getting the answers…" : "Saving…"}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              abort.current?.abort();
              setPhase(phase === "starting" ? "home" : phase === "grading" || phase === "revealing" ? "answering" : "selfcheck");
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
          {questions.some((q) => q.outdated) && (
            <p role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
              {plural(questions.filter((q) => q.outdated).length, "question")} here {questions.filter((q) => q.outdated).length === 1 ? "was" : "were"} written from text of the post that has since changed. The right answers shown afterwards come from the earlier text, so check them against the post.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-meta text-fg-muted">Answer from memory. Leave one empty to skip it.{questions.some((q) => q.kind !== "essay") && " Fill-in and multiple-choice questions are checked by the app, free."}</p>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPhase("home")} disabled={busy}>
              Stop this quiz
            </Button>
          </div>
          <ol className="space-y-4">
            {questions.map((q, i) => (
              <li key={q.id} className="space-y-1.5">
                <p className="text-meta font-medium text-fg">
                  {q.kind === "blank" ? <>{i + 1}. Fill in the blank{q.topic && <Badge className="ml-1 align-middle">{q.topic}</Badge>}</> : <>{i + 1}. {q.question} {q.topic && <Badge className="ml-1 align-middle">{q.topic}</Badge>}</>}
                  {q.outdated && <Badge tone="warning" className="ml-1 align-middle">Out of date</Badge>}
                </p>
                <AnswerField q={q} index={i} value={answers[i] ?? ""} onChange={(v) => setAnswers((a) => a.map((x, j) => (j === i ? v : x)))} disabled={busy} />
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => void checkWithAi()} disabled={busy}>
              {hasOpen && <IconSparkle className="size-4" />} {hasOpen ? "Check with AI" : "Check answers"}
            </Button>
            {hasOpen && (
              <Button type="button" variant="secondary" onClick={() => void showAnswers()} disabled={busy} title="Shows the saved answers so you can mark yourself. No AI, no tokens.">
                Show answers (free)
              </Button>
            )}
            {!hasOpen && <span className="text-label text-fg-muted">Checked by the app: free, no AI.</span>}
          </div>
        </div>
      )}

      {(phase === "selfcheck" || phase === "saving") && (
        <div className="space-y-4">
          <p className="text-meta text-fg-muted">Compare with the saved answers and mark yourself. No AI is used for this.</p>
          <ol className="space-y-3">
            {questions.map((q, i) => {
              const auto = coded[i];
              return (
                <li key={q.id} className="space-y-1.5 rounded-xl border border-border p-3 text-meta">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-fg">
                    <span>
                      {i + 1}. {q.kind === "blank" ? "Fill in the blank" : q.question}
                    </span>
                    {auto && <Badge tone={VERDICT[auto.verdict].tone}>{VERDICT[auto.verdict].label}</Badge>}
                    {q.outdated && <Badge tone="warning">Out of date</Badge>}
                  </p>
                  {auto ? (
                    <>
                      <CheckedDetail q={q} grade={auto} />
                      {auto.feedback && <p className="text-fg">{auto.feedback}</p>}
                      <ReadPoint noteId={noteId} grade={auto} />
                    </>
                  ) : (
                    <>
                      <p className="whitespace-pre-wrap break-words text-fg-muted">
                        <span className="font-medium">You: </span>
                        {showAnswer(q, answers[i] ?? "")}
                      </p>
                      <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-fg-muted">
                        <span className="font-medium text-fg">From your note{q.outdated ? " (as it was)" : ""}: </span>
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
                    </>
                  )}
                </li>
              );
            })}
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
              {summary.suggestion
                ? `That looks like “${GRADE_LABEL[summary.suggestion]}”.${showReminderHint ? " That button is outlined below. You still choose: the quiz does not change your schedule." : ""}`
                : `A quiz of ${plural(summary.total, "question")} is too short to suggest an answer for the reminder (${MIN_QUESTIONS_TO_SUGGEST} or more is enough).`}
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
                      {i + 1}. {q.kind === "blank" ? "Fill in the blank" : q.question}
                    </span>
                    <Badge tone={VERDICT[g.verdict].tone}>{VERDICT[g.verdict].label}</Badge>
                    {q.outdated && <Badge tone="warning">Out of date</Badge>}
                  </p>
                  {q.kind === "essay" ? (
                    <>
                      <p className="whitespace-pre-wrap break-words text-fg-muted">
                        <span className="font-medium">You: </span>
                        {showAnswer(q, answers[i] ?? "")}
                      </p>
                      {g.feedback && <p className="text-fg">{g.feedback}</p>}
                      {g.reference && (
                        <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-fg-muted">
                          <span className="font-medium text-fg">From your note{q.outdated ? " (as it was)" : ""}: </span>
                          {g.reference}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <CheckedDetail q={q} grade={g} />
                      {g.feedback && g.verdict !== "wrong" && <p className="text-fg">{g.feedback}</p>}
                    </>
                  )}
                  <ReadPoint noteId={noteId} grade={g} />
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="secondary" onClick={() => setPhase("home")}>
              Back to the questions
            </Button>
            <span className="text-label text-fg-muted">{source === "self" ? "Marked by you: no tokens used." : tokens === 0 ? "Checked by the app: no tokens used." : `${tokens.toLocaleString("en-US")} tokens used for this quiz.`}</span>
          </div>
        </div>
      )}
    </div>
  );
}
