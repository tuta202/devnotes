"use client";

import { AiLeft } from "@/components/ai-left";
import { useAiLeft } from "@/lib/ai-left";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useReportQuizSuggestion } from "@/components/quiz-suggestion";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { WritePicker, emptyAnswer, isFilled, type AskedQuestion } from "@/components/quiz-kinds-ui";
import { QUIZ_KINDS, QUIZ_MAX_ITEMS, type Grade, type QuizKind, type Verdict } from "@/lib/quiz";
import type { QuizOverview } from "@/lib/quiz-store";
import type { Usage } from "@/lib/ai";
import { POLL_MS, describeWrite, leftOutOf, plural, post, when, writingNow, type LeftOutItem, type Summary, type WriteNote, type WriteReport } from "./quiz/quiz-api";
import { AnsweringView, DoneView, LeftOutList, QuizChooser, SavedQuestions, SelfCheckView } from "./quiz/quiz-views";

type Asked = AskedQuestion;
type Phase = "loading" | "loadfailed" | "home" | "writing" | "starting" | "answering" | "grading" | "revealing" | "selfcheck" | "saving" | "done";

/** The questions are written ONCE by the AI (an explicit click that says what it costs) and kept; starting a quiz from them is free. Answers are checked by the AI or self-marked (free). It never answers the reminder for you: it only says which answer it looks like. */
export function QuizPanel({ noteId, showReminderHint = false, initial, onWorkChange, aiLeft = null, aiLimit = null }: { noteId: string; /** told when closing the window would lose something: answers being checked, or answers typed and not checked yet */ onWorkChange?: (working: boolean) => void; /** the three reminder buttons are on the same page: point at them */ showReminderHint?: boolean; /** what the page already knows; without it the panel asks the server when it opens */ initial?: QuizOverview; /** the uses left today and the daily allowance, when the page knows them (null: no limit) */ aiLeft?: number | null; aiLimit?: number | null }) {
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
  /** No AI use left today: writing questions would only be refused, so its buttons are off (the line at the top says why). */
  const usesLeft = useAiLeft(aiLeft);
  const noUses = usesLeft === 0;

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
      {/* Writing questions takes one use for each kind; checking answers with the AI takes one. Starting a quiz from saved questions is free. */}
      <AiLeft left={aiLeft} limit={aiLimit} />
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
            <div className="space-y-3 rounded-xl border border-dashed border-border px-4 py-4">
              <p className="text-card font-semibold text-fg">No questions yet for this post</p>
              {plan.tooShort ? (
                <p className="text-meta text-fg-muted">This post is too short to ask questions about. Write a little more first.</p>
              ) : plan.tooLong ? (
                <p className="text-meta text-fg-muted">This post is too long for a quiz (the limit is 60,000 characters).</p>
              ) : (
                <>
                  <p className="text-meta text-fg-muted">The AI reads the post and writes questions with the right answers taken from it. The questions are then saved: every quiz after that is free to start.</p>
                  <WritePicker overview={overview} usesLeft={usesLeft} disabled={busy || noUses} onWrite={writeQuestions} />
                </>
              )}
            </div>
          ) : (
            <>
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

              <SavedQuestions overview={overview} selected={selected} kindsSaved={kindsSaved} onToggle={toggle} setSelected={setSelected} />

              <QuizChooser
                overview={overview}
                selectedCount={selected.size}
                kindsSaved={kindsSaved}
                leftOut={leftOut}
                setLeftOut={setLeftOut}
                countText={countText}
                setCountText={setCountText}
                count={count}
                maxCount={maxCount}
                usable={usable}
                outdatedN={outdatedN}
                random={random}
                setRandom={setRandom}
                busy={busy}
                toAsk={toAsk}
                onStart={() => void startQuiz()}
              />


              {picker ? (
                <div className="space-y-3 rounded-xl border border-border px-4 py-3">
                  <WritePicker overview={overview} usesLeft={usesLeft} disabled={busy || noUses || plan.tooShort || plan.tooLong} onWrite={writeQuestions} initial={QUIZ_KINDS.filter((k) => overview.kinds[k].saved === 0 && k !== "essay").slice(0, 1)} onCancel={() => setPicker(false)} />
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-label text-fg-muted">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPicker(true)} disabled={busy || noUses || plan.tooShort || plan.tooLong}>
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
        <AnsweringView questions={questions} answers={answers} setAnswers={setAnswers} busy={busy} onStop={() => setPhase("home")} onCheck={() => void checkWithAi()} onShowAnswers={() => void showAnswers()} />
      )}

      {(phase === "selfcheck" || phase === "saving") && (
        <SelfCheckView noteId={noteId} questions={questions} answers={answers} references={references} coded={coded} marks={marks} setMarks={setMarks} saving={phase === "saving"} onSave={() => void saveSelf()} />
      )}

      {phase === "done" && summary && (
        <DoneView noteId={noteId} summary={summary} questions={questions} answers={answers} grades={grades} saved={saved} source={source} tokens={tokens} showReminderHint={showReminderHint} onBack={() => setPhase("home")} />
      )}
    </div>
  );
}
