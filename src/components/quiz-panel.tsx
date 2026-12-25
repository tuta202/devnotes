"use client";

import { AiLeft } from "@/components/ai-left";
import { useAiLeft } from "@/lib/ai-left";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { isFilled } from "@/components/quiz-kinds-ui";
import type { QuizOverview } from "@/lib/quiz-store";
import { writingNow } from "./quiz/quiz-api";
import { QuizHome } from "./quiz/quiz-home";
import type { Phase } from "./quiz/quiz-phase";
import { AnsweringView, DoneView, SelfCheckView } from "./quiz/quiz-views";
import { useQuestionBank } from "./quiz/use-question-bank";
import { useQuizChoice } from "./quiz/use-quiz-choice";
import { useQuizRun } from "./quiz/use-quiz-run";

/** The questions are written ONCE by the AI (an explicit click that says what it costs) and kept; starting a quiz from them is free. Answers are checked by the AI or self-marked (free). It never answers the reminder for you: it only says which answer it looks like. */
export function QuizPanel({ noteId, showReminderHint = false, initial, onWorkChange, aiLeft = null, aiLimit = null }: { noteId: string; /** told when closing the window would lose something: answers being checked, or answers typed and not checked yet */ onWorkChange?: (working: boolean) => void; /** the three reminder buttons are on the same page: point at them */ showReminderHint?: boolean; /** what the page already knows; without it the panel asks the server when it opens */ initial?: QuizOverview; /** the uses left today and the daily allowance, when the page knows them (null: no limit) */ aiLeft?: number | null; aiLimit?: number | null }) {
  const [phase, setPhase] = useState<Phase>(initial ? (initial.generating || writingNow.has(noteId) ? "writing" : "home") : "loading");
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  /** No AI use left today: writing questions would only be refused, so its buttons are off (the line at the top says why). */
  const usesLeft = useAiLeft(aiLeft);
  const noUses = usesLeft === 0;

  const controller = () => {
    abort.current?.abort();
    const c = new AbortController();
    abort.current = c;
    return c;
  };

  // Closing the window drops what is in flight (checking answers, getting a quiz) the way the other AI dialogs do. Writing the questions
  // is the exception: the server finishes it and saves, and the panel shows it again when it is opened.
  useEffect(() => {
    return () => abort.current?.abort();
  }, []);

  const bank = useQuestionBank({ noteId, initial, phase, setPhase, setError, controller });
  const { overview, remote } = bank;
  const choice = useQuizChoice(overview, bank.selected);
  const run = useQuizRun({ noteId, setPhase, setError, controller, onStart: bank.forgetWrote, reload: bank.loadOverview });
  const { questions, answers } = run;

  // Work that closing the window would throw away: a check in flight, or answers typed and not checked or saved yet (the questions being written are kept either way).
  const working =
    phase === "grading" || phase === "revealing" || phase === "saving" || ((phase === "answering" || phase === "selfcheck") && questions.some((q, i) => isFilled(q, answers[i] ?? "")));
  useLeaveWarning(working, "Your answers have not been checked yet. Leave this page and lose them?");
  useEffect(() => {
    onWorkChange?.(working);
    return () => onWorkChange?.(false);
  }, [working, onWorkChange]);

  const busy = phase === "starting" || phase === "writing" || phase === "grading" || phase === "revealing" || phase === "saving";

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
              void bank.loadOverview().then((ok) => setPhase(ok ? "home" : "loadfailed"));
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {phase === "home" && overview && overview.plan && <QuizHome overview={overview} bank={bank} choice={choice} busy={busy} usesLeft={usesLeft} noUses={noUses} onStart={() => void run.start(choice.request())} />}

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
              onClick={bank.cancelWriting}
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
        <AnsweringView questions={questions} answers={answers} setAnswers={run.setAnswers} busy={busy} onStop={() => setPhase("home")} onCheck={() => void run.checkWithAi()} onShowAnswers={() => void run.showAnswers()} />
      )}

      {(phase === "selfcheck" || phase === "saving") && (
        <SelfCheckView noteId={noteId} questions={questions} answers={answers} references={run.references} coded={run.coded} marks={run.marks} setMarks={run.setMarks} saving={phase === "saving"} onSave={() => void run.saveSelf()} />
      )}

      {phase === "done" && run.summary && (
        <DoneView noteId={noteId} summary={run.summary} questions={questions} answers={answers} grades={run.grades} saved={run.saved} source={run.source} tokens={run.tokens} showReminderHint={showReminderHint} onBack={() => setPhase("home")} />
      )}
    </div>
  );
}
