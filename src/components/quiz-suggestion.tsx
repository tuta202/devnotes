"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/cn";
import type { ReviewGrade } from "@/lib/review";

/** What the last quiz on this page suggests for the review buttons: the grade and the score behind it. */
export type QuizSuggestion = { grade: ReviewGrade; points: number; total: number };

type Ctx = { suggestion: QuizSuggestion | null; setSuggestion: (s: QuizSuggestion | null) => void };
const QuizSuggestionContext = createContext<Ctx | null>(null);

/**
 * Lets the quiz panel and the review buttons, which sit apart on the review page, share one fact: what the quiz just
 * suggested. It is only a hint held in the browser: it changes nothing until the person presses a button.
 */
export function QuizSuggestionProvider({ children }: { children: ReactNode }) {
  const [suggestion, set] = useState<QuizSuggestion | null>(null);
  const setSuggestion = useCallback((s: QuizSuggestion | null) => set(s), []);
  const value = useMemo(() => ({ suggestion, setSuggestion }), [suggestion, setSuggestion]);
  return <QuizSuggestionContext.Provider value={value}>{children}</QuizSuggestionContext.Provider>;
}

/** For the quiz panel: report a result, or clear it (null). Does nothing where there are no review buttons (the editor's dialog). */
export function useReportQuizSuggestion() {
  return useContext(QuizSuggestionContext)?.setSuggestion ?? noop;
}
const noop = () => {};

export type GradeChoice = { grade: ReviewGrade; label: string; again: string; className: string };

/**
 * The three "How well did you remember it?" buttons. They submit the form around them (the server action is the form's);
 * the one the quiz suggests is outlined and says so. The person can still press any of them.
 */
export function GradeButtons({ choices }: { choices: GradeChoice[] }) {
  const suggestion = useContext(QuizSuggestionContext)?.suggestion ?? null;
  // Once one is pressed the others are off until the server answers: a second press would move the schedule a second step.
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {choices.map((c) => {
        const suggested = suggestion?.grade === c.grade;
        return (
          <button
            key={c.grade}
            type="submit"
            name="grade"
            value={c.grade}
            disabled={pending}
            className={cn(c.className, pending && "opacity-60", suggested && "ring-2 ring-brand ring-offset-2 ring-offset-surface")}
            aria-describedby={suggested ? "quiz-suggested" : undefined}
          >
            <span>{c.label}</span>
            <span className="text-label font-normal opacity-75">Again in {c.again}</span>
            {suggested && (
              <span id="quiz-suggested" className="text-label font-semibold">
                Suggested by your quiz: {suggestion.points} of {suggestion.total}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
